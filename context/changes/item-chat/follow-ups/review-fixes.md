# Follow-ups — item-chat

## Render chat answers as Markdown with explicit code copy

Answers are plain text in S-04. SCREENS.md asks for safe rendering of incomplete Markdown and keyboard-accessible code-copy buttons, and for sharing completed answers.

Trigger: S-05

## Revisit the usage API for the chat budget

The chat stops at any `rate_limit_event` status other than `allowed` and keeps a fixed daily budget; the SDK's usage API is experimental. Replace the guess when a stable one exists.

Trigger: SDK upgrade
