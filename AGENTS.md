# Project instructions

## User prompt history

- The user requests that every prompt they give in this project be saved in the project-root `prompts.txt`.
- For each new user-authored message, append its text verbatim to `prompts.txt` before carrying out the request or replying. Continue the numbered `--- Prompt N ---` format and preserve line breaks.
- Preserve existing entries. Do not log the same message twice during retries or resumed work; identical text in a genuinely new message should still receive a new entry.
- Log only actual user-authored messages, not system/developer instructions, tool output, background notifications, or assistant responses.
- If logging fails, tell the user rather than claiming the prompt was saved.
- Keep the prompt history and these project-specific instructions local to this project. Do not upload or copy them to external backup repositories or services without explicit user permission.
