const { SlashCommandBuilder } = require('discord.js');
const voiceManager = require('../utils/voiceManager');
const transcriptionService = require('../utils/transcriptionService');
const muteManager = require('../utils/muteManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('leave')
        .setDescription('Leave the voice channel and stop listening'),
    async execute(interaction) {
        await interaction.deferReply();

        if (!voiceManager.isConnected(interaction.guild)) {
            await interaction.editReply('I\'m not connected to any voice channel!');
            return;
        }

        try {
            // Stop all transcriptions for this guild
            const connectedUsers = voiceManager.getConnectedUsers(interaction.guild);
            const guildId = interaction.guild.id;
            for (const userId of connectedUsers) {
                transcriptionService.stopListening(guildId, userId);
                voiceManager.stopListening(interaction.guild, userId);
            }

            // Unmute all users the bot muted before leaving
            await muteManager.unmuteAllForGuild(interaction.guild);

            // Leave the channel
            await voiceManager.leaveChannel(interaction.guild);
            
            // Clear transcription buffers for this guild
            transcriptionService.stopAllForGuild(guildId);

            await interaction.editReply('Left the voice channel and stopped listening.');
        } catch (error) {
            console.error('Error leaving voice channel:', error);
            await interaction.editReply('Failed to leave the voice channel.');
        }
    },
};

