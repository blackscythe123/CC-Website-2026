---
title: "Voxa"
tagline: "Talk instead of typing, in any app."
summary: "Voxa is a dictation app for Windows and Android. Hold a shortcut and speak; it turns your voice into text with your own ChatGPT account (a free one works) and pastes it where your cursor is. There's a Mac build too, but nobody has tried it on a real Mac yet."
features: ["Pastes into chats, email, documents and Claude Code in VS Code","Hold to talk, or tap the shortcut once to start and again to stop","Long pauses get trimmed before upload, so long dictations go through","If you're offline, it keeps the dictation and sends it later","History you can search, play back, edit and send again","A word list for names ChatGPT keeps spelling wrong","Checks for updates; Windows installs them on its own"]
stack: ["Rust","GPUI","Kotlin","Jetpack Compose","UniFFI","Silero VAD","ONNX Runtime","Inno Setup","GitHub Actions"]
note: "Free and open source, Apache-2.0"
url: "https://github.com/blackscythe123/voxa"
status: "active"
---
The first version was an Electron app. Voxa is Rust now. The little status bar that shows it's listening appears about 30 ms after you press the shortcut, and the app uses about 65 MB of memory.

Most of the code is shared. One Rust core handles the whole dictation flow, and the desktop app on top of it is built with GPUI. On Android, Voxa is a voice keyboard: a thin Kotlin and Compose layer calling that same core through UniFFI.

Before anything is uploaded, a speech detector (Silero) cuts out the long silences. Audio goes to ChatGPT only while you're dictating, and your history and recordings stay on your device. Sign-in happens on ChatGPT's own page, so Voxa never sees your password. One honest caveat: it talks to ChatGPT through your normal web session, not an official API.

Installers for Windows and Android are on the GitHub releases page. Windows may show a SmartScreen warning the first time (More info, then Run anyway), and Android will ask you to allow installing apps from outside the Play Store. The README covers building it yourself.
