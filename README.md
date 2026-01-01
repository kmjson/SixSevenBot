# Six-Seven Bot

A Discord bot built with Discord.js that listens to voice channels, transcribes speech to text, and automatically mutes users who say "six seven" or variations.

## Features

- 🎤 **Voice Channel Listening**: Join voice channels and listen to all users
- 📝 **Real-time Transcription**: Convert speech to text using local Whisper model (offline, no API costs)
- 👥 **Per-User Transcription**: Track and transcribe each user's speech separately
- 🔇 **Auto-Mute**: Automatically mutes users for 30 seconds when they say "six seven" or variations
- 🌐 **Multi-Server Support**: Works independently across multiple Discord servers
- 📊 **Console Logging**: All transcriptions are logged to console with usernames

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure your bot:**
   - Create a `.env` file in the root directory
   - Get your Discord bot token from [Discord Developer Portal](https://discord.com/developers/applications)
   - Add the following to your `.env` file:
     ```
     DISCORD_TOKEN=your_bot_token_here
     ```
   - **Note:** The bot uses a local Whisper model for transcription - no API keys needed!

3. **Invite your bot to your server:**
   - Go to the Discord Developer Portal
   - Select your application
   - Go to OAuth2 > URL Generator
   - Select the `bot` scope and the following permissions:
     - Connect (to join voice channels)
     - Speak (to receive audio)
     - Mute Members (to mute users who say "six seven")
     - Use Slash Commands
     - Send Messages (for mute notifications)
   - Use the generated URL to invite your bot

4. **Run the bot:**
   ```bash
   npm start
   ```

## Commands

- `/join [channel]` - Join a voice channel and start listening to users. Transcriptions are logged to console.
- `/leave` - Leave the voice channel, stop listening, and unmute all users the bot had muted.
- `/status` - Check the bot's voice connection status and see which users are being transcribed.
- `/ping` - Test command to check if the bot is responding.

## Usage

1. Use `/join` to join a voice channel where users are speaking
2. The bot will automatically start listening to all non-bot users in the channel
3. Speech will be transcribed and logged to the console with usernames
4. If a user says "six seven" or variations (6.7, 6/7, sixseven, etc.), they will be:
   - Automatically muted for 30 seconds
   - A notification will be sent to the text channel where `/join` was used
5. Users are automatically unmuted after 30 seconds
6. Use `/leave` when you're done - the bot will unmute all users it had muted before leaving

## Project Structure

```
six-seven-bot/
├── commands/              # Slash command files
│   ├── join.js           # Join voice channel command
│   ├── leave.js          # Leave voice channel command
│   ├── status.js         # Status check command
│   └── ping.js           # Test command
├── utils/                 # Utility modules
│   ├── voiceManager.js   # Handles voice connections and audio streaming
│   ├── transcriptionService.js  # Handles speech-to-text transcription
│   └── muteManager.js    # Handles muting/unmuting users
├── index.js               # Main bot file
├── deploy-commands.js     # Manual command deployment script (optional)
├── package.json           # Dependencies and scripts
├── .env                   # Environment variables (not in git)
└── README.md              # This file
```

## Adding Commands

Create new command files in the `commands/` directory. Each command should export:
- `data`: A SlashCommandBuilder object
- `execute`: An async function that handles the command

Example:
```javascript
const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Replies with Pong!'),
    async execute(interaction) {
        await interaction.reply('Pong!');
    },
};
```

## Technical Details

### Voice Processing
- The bot uses `@discordjs/voice` to connect to Discord voice channels
- Audio is received as Opus-encoded streams and decoded to PCM format
- Audio is buffered for 10 seconds before transcription to improve accuracy
- Each user's audio stream is processed independently

### Transcription
- Uses local Whisper model (Xenova/whisper-tiny) for speech-to-text conversion
- Runs completely offline - no API calls or costs
- Audio is converted from 48kHz stereo PCM to 16kHz mono Float32Array
- Transcriptions are logged to console with usernames
- Model downloads automatically on first run (~75MB)

### Mute Functionality
- Automatically detects "six seven" variations: "6.7", "6/7", "6, 7.", "six seven", "sixseven"
- Mutes users for 30 seconds when detected
- Automatically unmutes after the duration expires
- Sends notifications to the text channel where `/join` was used
- Unmutes all users when the bot leaves a server
- Multi-server support - each server's mutes are tracked independently

### Requirements
- Node.js 16.9.0 or higher
- Discord bot with voice permissions
- ~200MB disk space (for the Whisper model - downloads automatically)
- System audio libraries (for Opus codec):
  - **Windows**: Usually included, but may need Visual C++ Redistributable
  - **Linux**: `sudo apt-get install libopus-dev opus-tools` (Debian/Ubuntu) or equivalent
  - **macOS**: `brew install opus`

## Troubleshooting

- **Bot can't join voice channel**: Make sure the bot has "Connect" and "Speak" permissions
- **Bot can't mute users**: Make sure the bot has "Mute Members" permission and is above the user in the role hierarchy
- **No transcriptions appearing**: Wait for the model to load (first run takes ~1 minute). Check console for model loading status.
- **Double transcriptions**: This was fixed - make sure you're using the latest version
- **Audio quality issues**: Ensure users have good microphone quality and stable connection
- **Model loading slow**: First run downloads the model (~75MB). Subsequent runs are faster.

## Resources

- [Discord.js Documentation](https://discord.js.org/)
- [Discord.js Voice Guide](https://discordjs.guide/voice/)
- [Discord Developer Portal](https://discord.com/developers/applications)
- [@xenova/transformers](https://github.com/xenova/transformers.js) - Local Whisper model

