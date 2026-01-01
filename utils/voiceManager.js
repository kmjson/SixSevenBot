const { joinVoiceChannel, VoiceConnectionStatus } = require('@discordjs/voice');
const prism = require('prism-media');

class VoiceManager {
    constructor() {
        this.connections = new Map(); // guildId -> connection info
    }

    async joinChannel(channel) {
        const guildId = channel.guild.id;
        
        // Clean up existing connection if any
        if (this.connections.has(guildId)) {
            await this.leaveChannel(channel.guild);
        }

        const connection = joinVoiceChannel({
            channelId: channel.id,
            guildId: guildId,
            adapterCreator: channel.guild.voiceAdapterCreator,
            selfDeaf: false,
            selfMute: false,
        });

        // Handle connection events
        connection.on(VoiceConnectionStatus.Ready, () => {
            console.log(`Connected to voice channel in ${channel.guild.name}`);
        });

        connection.on(VoiceConnectionStatus.Disconnected, () => {
            console.log(`Disconnected from voice channel in ${channel.guild.name}`);
            this.removeVoiceStateUpdateHandler(channel.guild);
            this.cleanup(guildId);
        });

        // Store connection info
        this.connections.set(guildId, {
            connection,
            receivers: new Map(),
            notificationChannel: null,
            voiceStateUpdateHandler: null
        });

        return connection;
    }

    cleanup(guildId) {
        const connectionInfo = this.connections.get(guildId);
        if (connectionInfo) {
            for (const [userId, receiverInfo] of connectionInfo.receivers) {
                if (receiverInfo.decoder) receiverInfo.decoder.destroy();
                if (receiverInfo.subscription) receiverInfo.subscription.destroy();
            }
        }
        this.connections.delete(guildId);
    }

    async leaveChannel(guild) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        
        if (!connectionInfo) return;
        
        this.removeVoiceStateUpdateHandler(guild);
        
        for (const [userId, receiverInfo] of connectionInfo.receivers) {
            if (receiverInfo.decoder) receiverInfo.decoder.destroy();
            if (receiverInfo.subscription) receiverInfo.subscription.destroy();
        }
        
        if (connectionInfo.connection) {
            connectionInfo.connection.destroy();
        }
        
        this.connections.delete(guildId);
    }

    startListening(guild, userId, onAudioData) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        
        if (!connectionInfo) {
            throw new Error('Not connected to a voice channel');
        }

        // Check if already listening to this user
        if (connectionInfo.receivers.has(userId)) {
            return; // Already listening
        }

        const connection = connectionInfo.connection;
        
        // Subscribe to the user's audio
        const receiver = connection.receiver;
        
        try {
            const subscription = receiver.subscribe(userId, {
                end: {
                    behavior: 'silence'
                }
            });

            // Process audio stream
            const opusDecoder = new prism.opus.Decoder({ 
                frameSize: 960, 
                channels: 2, 
                rate: 48000 
            });

            const pcmStream = subscription.pipe(opusDecoder);

            // Store receiver info
            connectionInfo.receivers.set(userId, {
                subscription,
                decoder: opusDecoder,
                stream: pcmStream
            });

            // Handle audio data
            pcmStream.on('data', (chunk) => {
                if (onAudioData && chunk && chunk.length > 0) {
                    onAudioData(userId, chunk);
                }
            });

            pcmStream.on('error', (error) => {
                if (!error.message.includes('Invalid packet') && !error.message.includes('decode error')) {
                    console.error(`Error processing audio for user ${userId}:`, error);
                }
            });

            subscription.on('error', (error) => {
                const errorMessage = error.message || '';
                const shouldIgnore = 
                    errorMessage.includes('Invalid packet') ||
                    errorMessage.includes('DecryptionFailed') ||
                    errorMessage.includes('UnencryptedWhenPassthroughDisabled') ||
                    error.code === 'GenericFailure';
                
                if (!shouldIgnore) {
                    console.error(`Subscription error for user ${userId}:`, error);
                }
            });
        } catch (error) {
            console.error(`Failed to subscribe to user ${userId}:`, error);
            throw error;
        }
    }

    stopListening(guild, userId) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        
        if (!connectionInfo) {
            return;
        }

        const receiverInfo = connectionInfo.receivers.get(userId);
        if (receiverInfo) {
            receiverInfo.decoder.destroy();
            receiverInfo.subscription.destroy();
            connectionInfo.receivers.delete(userId);
        }
    }

    isConnected(guild) {
        return this.connections.has(guild.id);
    }

    getConnectedUsers(guild) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        if (!connectionInfo) return [];
        
        return Array.from(connectionInfo.receivers.keys());
    }

    setNotificationChannel(guild, channel) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        if (connectionInfo) {
            connectionInfo.notificationChannel = channel;
        }
    }

    getNotificationChannel(guild) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        return connectionInfo?.notificationChannel || null;
    }

    isListening(guild, userId) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        return connectionInfo?.receivers.has(userId) || false;
    }

    setVoiceStateUpdateHandler(guild, handler) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        if (connectionInfo) {
            if (connectionInfo.voiceStateUpdateHandler) {
                guild.client.off('voiceStateUpdate', connectionInfo.voiceStateUpdateHandler);
            }
            connectionInfo.voiceStateUpdateHandler = handler;
        }
    }

    removeVoiceStateUpdateHandler(guild) {
        const guildId = guild.id;
        const connectionInfo = this.connections.get(guildId);
        if (connectionInfo && connectionInfo.voiceStateUpdateHandler) {
            guild.client.off('voiceStateUpdate', connectionInfo.voiceStateUpdateHandler);
            connectionInfo.voiceStateUpdateHandler = null;
        }
    }
}

module.exports = new VoiceManager();

