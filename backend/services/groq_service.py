"""Groq LLM client wrapper."""
from __future__ import annotations

import os
from typing import Any

from groq import Groq


def get_groq_model() -> str:
    return os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")


def get_groq_client() -> Groq:
    api_key = os.getenv("GROQ_API_KEY", "")
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is not configured")
    return Groq(api_key=api_key)


def chat_completion(
    messages: list[dict[str, Any]],
    *,
    tools: list[dict[str, Any]] | None = None,
    response_format: dict[str, str] | None = None,
    temperature: float = 0.2,
):
    """Execute a Groq chat completion request."""
    client = get_groq_client()
    kwargs: dict[str, Any] = {
        "model": get_groq_model(),
        "messages": messages,
        "temperature": temperature,
    }
    if tools is not None:
        kwargs["tools"] = tools
    if response_format is not None:
        kwargs["response_format"] = response_format
    return client.chat.completions.create(**kwargs).choices[0].message
