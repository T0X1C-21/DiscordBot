# DiscordBot

Play music in Discord with text or spoken English commands. Each server gets a separate queue of up to 50 waiting songs. The bot leaves when the last human disconnects.

## Windows setup

Use Node.js 22.23 or newer and Python 3.12. From the project directory in PowerShell, run

```powershell
npm.cmd ci
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications). On the Bot page enable **Message Content Intent** and generate a bot token. Put it after `DISCORD_TOKEN=` in the local `.env`. Keep it private.
2. Under Installation configure Guild Install with the bot scope and View Channels, Send Messages, Connect and Speak permissions. Open the install link and select your server.
3. Run `npm.cmd start` and keep the process running. Join a regular voice channel. Type `!play Yellow by Coldplay` for text-only playback or `!join` to enable your voice commands. Use a text channel everyone in the voice session can see. Playback notices go to the channel where the session began.

## Commands

| Text | Say after opting in | Effect |
| --- | --- | --- |
| !join | DJ, join | Connect and opt in to local speech recognition |
| !play Yellow by Coldplay | DJ, play Yellow by Coldplay | Play now or add to queue |
| !pause | DJ, pause | Pause |
| !resume | DJ, resume | Continue |
| !skip | DJ, skip | Advance one song |
| !queue | DJ, queue | Show current request and upcoming songs |
| !stop | DJ, stop | Clear queue and stop playback |
| !listenoff | DJ, listen off | Disable recognition for yourself |
| !leave | DJ, leave | Disconnect everyone from the bot session |
| !help | DJ, help | List commands |
| !status | DJ, status | Check the voice connection, audio progress, outgoing packet count and mute settings |

Anyone in the same voice channel can control the queue. Each speaker must type `!join` first, including after leaving voice. The bot cannot hear a spoken command before connecting. Give a title or artist after “DJ, play this music”. The bot does not identify ambient music.

You can also say “Hey DJ, pause the music”, “DJ, next song” or “DJ, please continue”. After “DJ” or “DJ, play”, you have a short window to finish the command in a second phrase. The model starts loading at opt-in. The bot acknowledges the first play request while it loads and buffers one upcoming track to reduce gaps.

### Filter a song request

Put a language or version after the song name. Filters apply only to that request, including when queued.

| Say | Type |
| --- | --- |
| DJ, play Naatu Naatu Telugu song | !play Naatu Naatu in Telugu |
| DJ, play Yellow acoustic | !play Yellow acoustic |
| DJ, play Kesariya Hindi remix | !play Kesariya Hindi remix |

Languages include Telugu, Hindi, Tamil, Kannada, Malayalam, Punjabi, Bengali, Marathi, Gujarati, English, Urdu, Odia, Bhojpuri, Spanish, Korean, Japanese and French. Versions include acoustic, live, remix, instrumental, karaoke, cover, lo-fi, slowed and original.

Filtered requests check the first 12 YouTube search results for matching title labels. This adds search time. A missing or misleading label can affect the result. The bot shows the selected title and skips requests with no match. Paste a direct track link to bypass filtering.

### Indian English

Use English commands with your usual accent, for example “DJ, play Tum Hi Ho by Arijit Singh” or “Hey DJ, kindly play Naatu Naatu from RRR”. The local recognizer uses Indian English music vocabulary. It still expects English commands.

For names it often mishears, add a line like `WHISPER_VOCABULARY=Vaathi Coming, Samajavaragamana, Sunidhi Chauhan` to your local `.env` and restart the bot. Use a short list of names in Latin script (up to 240 characters). This gives Whisper spelling hints and can affect other similar-sounding titles.

### Audio and privacy

- Use song names or individual HTTPS links from YouTube, YouTube Music, Spotify, SoundCloud or Bandcamp. Spotify links use public embed metadata to search YouTube. Matches may differ. No Spotify account playback or playlists.
- YouTube playback tries the best audio-only HLS stream first, then falls back to the standard yt-dlp selection if no audio arrives. FFmpeg encodes stereo Opus at 48 kHz with a 160 kbps target. Source quality and Discord channel bitrate limit the result. Use material you have permission to stream. Restricted content, provider changes and anti-bot checks can prevent playback.
- The first voice request downloads the Whisper base.en model from Hugging Face. Opted-in speech is processed locally in memory in clips up to 12 seconds, including speech before the wake word. No recordings are saved. Recognized song requests go to the music provider and appear in chat. Inform channel participants before enabling listening. Use headphones to avoid feedback.
- Discord voice reception is undocumented and can change. If recognition fails, check the host console, model access and server mute/deafen settings. Run `npm.cmd test` to check parsing and source selection.
