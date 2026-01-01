const { SlashCommandBuilder, ChannelType } = require('discord.js');
const voiceManager = require('../utils/voiceManager');
const transcriptionService = require('../utils/transcriptionService');
const muteManager = require('../utils/muteManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('join')
        .setDescription('Join a voice channel and start listening to users')
        .addChannelOption(option =>
            option
                .setName('channel')
                .setDescription('The voice channel to join')
                .setRequired(true)
        ),
    async execute(interaction) {
        await interaction.deferReply();

        const channel = interaction.options.getChannel('channel');

        if (!channel || channel.type !== ChannelType.GuildVoice) {
            await interaction.editReply('Please provide a valid voice channel!');
            return;
        }

        try {
            // Join the voice channel
            await voiceManager.joinChannel(channel);
            
            // Store the text channel for notifications
            voiceManager.setNotificationChannel(interaction.guild, interaction.channel);

            // Wait a moment for the connection to fully establish encryption
            await new Promise(resolve => setTimeout(resolve, 2000));

            const guildId = interaction.guild.id;
            const members = channel.members;
            const handleTranscription = async (userId, transcription) => {
                if (transcription && transcription.trim().length > 0) {
                    try {
                        const user = await interaction.client.users.fetch(userId);
                        console.log(`[Transcription] ${user.username}: ${transcription}`);
                        
                        const text = transcription.toLowerCase();
                        const patterns = ["6, 7.", "6.7", "6/7", "six seven", "sixseven"];
                        
                        if (patterns.some(pattern => text.includes(pattern))) {
                            const member = await interaction.guild.members.fetch(userId);
                            if (member && member.voice.channelId === channel.id) {
                                await muteManager.muteUser(member);
                                console.log(`⚠️ Muted ${user.username} for saying "six seven"`);
                                
                                const notificationChannel = voiceManager.getNotificationChannel(interaction.guild);
                                if (notificationChannel) {
                                    try {
                                        await notificationChannel.send(`⚠️ **${user.username}** has been muted for saying "six seven"`);
                                    } catch (error) {
                                        console.error('Error sending mute notification:', error);
                                    }
                                }
                            }
                        }
                    } catch (error) {
                        console.log(`[Transcription] User ${userId}: ${transcription}`);
                    }
                }
            };

            for (const [userId, member] of members) {
                if (!member.user.bot && member.voice.channelId === channel.id) {
                    try {
                        if (!voiceManager.isListening(interaction.guild, userId)) {
                            voiceManager.startListening(interaction.guild, userId, (userId, audioChunk) => {
                                transcriptionService.processAudioStream(guildId, userId, audioChunk, handleTranscription);
                            });
                        }
                    } catch (error) {
                        console.error(`Failed to start listening to user ${userId}:`, error.message);
                    }
                }
            }

            const voiceStateUpdateHandler = (oldState, newState) => {
                if (newState.guild.id !== guildId || newState.channelId !== channel.id || newState.member.user.bot) {
                    return;
                }
                
                if (!voiceManager.isConnected(interaction.guild)) {
                    return;
                }
                
                const userId = newState.member.id;
                if (!voiceManager.isListening(interaction.guild, userId)) {
                    try {
                        voiceManager.startListening(interaction.guild, userId, (userId, audioChunk) => {
                            transcriptionService.processAudioStream(guildId, userId, audioChunk, handleTranscription);
                        });
                    } catch (error) {
                        console.error(`Failed to start listening to user ${userId} in voiceStateUpdate handler:`, error.message);
                    }
                }
            };

            voiceManager.setVoiceStateUpdateHandler(interaction.guild, voiceStateUpdateHandler);
            interaction.client.on('voiceStateUpdate', voiceStateUpdateHandler);

            await interaction.editReply(
                `Joined ${channel.name}!` 
            );
        } catch (error) {
            console.error('Error joining voice channel:', error);
            await interaction.editReply('Failed to join the voice channel. Make sure I have permission to join!');
        }
    },
};

