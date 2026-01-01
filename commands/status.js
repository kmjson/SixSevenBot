const { SlashCommandBuilder } = require('discord.js');
const voiceManager = require('../utils/voiceManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('status')
        .setDescription('Check the bot\'s voice connection status'),
    async execute(interaction) {
        const isConnected = voiceManager.isConnected(interaction.guild);
        
        if (!isConnected) {
            await interaction.reply('Not connected to any voice channel.');
            return;
        }

        const connectedUsers = voiceManager.getConnectedUsers(interaction.guild);

        let statusMessage = `**Voice Status:**\n`;
        statusMessage += `- Connected: Yes\n`;
        statusMessage += `- Listening to ${connectedUsers.length} user(s)\n`;

        if (connectedUsers.length > 0) {
            statusMessage += `\n**Users being transcribed:**\n`;
            for (const userId of connectedUsers) {
                try {
                    const user = await interaction.client.users.fetch(userId);
                    statusMessage += `- ${user.username}\n`;
                } catch (error) {
                    statusMessage += `- User ${userId}\n`;
                }
            }
        }

        await interaction.reply(statusMessage);
    },
};

