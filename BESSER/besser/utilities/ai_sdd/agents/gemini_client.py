"""
Gemini API Client for AI-SDD Agents
====================================

Provides synchronous calls to Google's Gemini API
with automatic model fallback and retry logic.

Uses the modern `google.genai` SDK.

Ported from the TypeScript implementation in SDD v4.

Model fallback strategy:
  1. gemini-2.0-flash       — fast, high free-tier quota
  2. gemini-1.5-flash       — separate quota pool, very generous free tier
  3. gemini-1.5-pro         — separate quota pool, higher quality
  4. gemini-2.5-flash       — newest but often overloaded (503)
  5. gemini-2.5-pro         — newest pro, lowest free-tier quota

Each model has its OWN independent daily quota on the free tier,
so cycling through them maximizes availability.
"""

import logging
import re
import time
from typing import Optional, Callable

from google import genai
from google.genai import types

logger = logging.getLogger(__name__)

# Models ordered by reliability / free-tier availability
# Each model has SEPARATE daily quotas on the free tier
MODELS = [
    "gemini-2.0-flash",
    "gemini-1.5-flash",
    "gemini-1.5-pro",
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2.0-flash-001",
    "gemini-2.0-flash-lite",
    "gemini-2.0-flash-lite-001",
    "gemini-2.5-flash-lite",
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-pro-latest",
    "gemini-2.5-flash-preview-tts",
    "gemini-2.5-pro-preview-tts",
    "gemini-3-flash-preview",
    "gemini-3-pro-preview",
    "gemini-3.1-pro-preview",
    "gemini-3.1-pro-preview-customtools",
    "gemini-3.1-flash-lite-preview",
    "deep-research-pro-preview-12-2025",
    "gemini-robotics-er-1.5-preview",
    "gemini-2.5-computer-use-preview-10-2025",
    "gemma-3-1b-it",
    "gemma-3-4b-it",
    "gemma-3-12b-it",
    "gemma-3-27b-it",
    "gemma-3n-e2b-it",
    "gemma-3n-e4b-it",
    "gemma-4-26b-a4b-it",
    "gemma-4-31b-it",
    "lyria-3-clip-preview",
    "lyria-3-pro-preview",
]


def _parse_retry_delay(error_msg: str) -> Optional[float]:
    """Extract the retryDelay seconds from a Gemini error message."""
    match = re.search(r"retryDelay.*?(\d+(?:\.\d+)?)\s*s", error_msg)
    if match:
        return float(match.group(1))
    return None


def _is_quota_zero(error_msg: str) -> bool:
    """Check if the error indicates the model's daily quota is fully exhausted (limit: 0)."""
    return "limit: 0" in error_msg or "PerDay" in error_msg


class GeminiClient:
    """
    Manages Gemini API calls with automatic model fallback and exponential backoff.

    Designed to be instantiated once and shared across all agents.
    Future MCP migration: this becomes the transport layer.
    """

    def __init__(self, api_key: str):
        self._api_key = api_key
        self._client = genai.Client(api_key=api_key)
        # Track models that are fully exhausted for the day
        self._exhausted_models: set[str] = set()
        logger.info("[GeminiClient] Configured with API key (%d models available)", len(MODELS))

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def call(
        self,
        system_prompt: str,
        user_input: str,
        on_chunk: Optional[Callable[[str], None]] = None,
    ) -> str:
        """
        Call Gemini with automatic model fallback and retry.

        Args:
            system_prompt: The system instruction for the model.
            user_input: The user's input text.
            on_chunk: Optional callback for streaming chunks.

        Returns:
            The complete response text.

        Raises:
            RuntimeError: If all models and retries are exhausted.
        """
        last_error: Optional[Exception] = None

        # Filter out models we know are exhausted for today
        available_models = [m for m in MODELS if m not in self._exhausted_models]
        if not available_models:
            # Reset and try all — maybe some recovered
            logger.info("[GeminiClient] All models marked exhausted; resetting and retrying all")
            self._exhausted_models.clear()
            available_models = MODELS.copy()

        for model_name in available_models:
            max_retries = 2 if model_name in ("gemini-2.5-flash", "gemini-2.5-pro") else 3

            for attempt in range(max_retries):
                try:
                    logger.info(
                        "[GeminiClient] Trying %s, attempt %d/%d",
                        model_name, attempt + 1, max_retries,
                    )

                    config = types.GenerateContentConfig(
                        system_instruction=system_prompt,
                    )

                    if on_chunk:
                        # Streaming mode
                        full_text = ""
                        for chunk in self._client.models.generate_content_stream(
                            model=model_name,
                            contents=user_input,
                            config=config,
                        ):
                            text = chunk.text or ""
                            full_text += text
                            on_chunk(text)
                        return full_text
                    else:
                        # Non-streaming mode
                        response = self._client.models.generate_content(
                            model=model_name,
                            contents=user_input,
                            config=config,
                        )
                        return response.text

                except Exception as e:
                    last_error = e
                    error_msg = str(e)
                    logger.warning(
                        "[GeminiClient] Error with %s (attempt %d): %s",
                        model_name, attempt + 1, error_msg[:200],
                    )

                    # 404 NOT_FOUND — model doesn't exist or deprecated
                    if "404" in error_msg or "NOT_FOUND" in error_msg:
                        logger.info(
                            "[GeminiClient] %s not found (404). Marking as unavailable.",
                            model_name,
                        )
                        self._exhausted_models.add(model_name)
                        break  # skip to next model

                    # 503 UNAVAILABLE — model overloaded, skip to next model immediately
                    if "503" in error_msg or "UNAVAILABLE" in error_msg:
                        logger.info(
                            "[GeminiClient] %s is overloaded (503). Skipping to next model.",
                            model_name,
                        )
                        break  # don't retry this model, move to next

                    # 400 BAD_REQUEST — model doesn't support this request type
                    if "400" in error_msg and ("not supported" in error_msg or "generateContent" in error_msg):
                        logger.info(
                            "[GeminiClient] %s doesn't support generateContent. Skipping.",
                            model_name,
                        )
                        self._exhausted_models.add(model_name)
                        break

                    # 429 RESOURCE_EXHAUSTED
                    if any(kw in error_msg for kw in ["429", "RESOURCE_EXHAUSTED", "quota"]):

                        # If daily quota is at limit: 0, mark model as exhausted and skip
                        if _is_quota_zero(error_msg):
                            logger.info(
                                "[GeminiClient] %s daily quota fully exhausted. Skipping.",
                                model_name,
                            )
                            self._exhausted_models.add(model_name)
                            break  # move to next model

                        # Per-minute rate limit — parse retryDelay and wait
                        delay = _parse_retry_delay(error_msg)
                        wait_time = delay if delay else (2 ** (attempt + 1)) * 2.0
                        # Cap wait to 30s to avoid blocking forever
                        wait_time = min(wait_time, 30.0)
                        logger.info(
                            "[GeminiClient] Rate limited on %s. Waiting %.1fs...",
                            model_name, wait_time,
                        )
                        time.sleep(wait_time)
                        continue

                    # Other error (auth, invalid request, etc.) — skip model
                    break

        raise RuntimeError(
            f"All Gemini models failed. Last error: {last_error}\n"
            f"Exhausted models: {self._exhausted_models}\n"
            f"Tip: Wait a few minutes for rate limits to reset, or use a paid API key."
        )

    def call_simple(self, system_prompt: str, user_input: str) -> str:
        """Non-streaming call. Convenience wrapper."""
        return self.call(system_prompt, user_input)
