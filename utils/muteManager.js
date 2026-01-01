class MuteManager {
    constructor() {
        this.muteTimeouts = new Map();
        this.muteDuration = 30000;
    }

    _getKey(guildId, userId) {
        return `${guildId}:${userId}`;
    }

    async muteUser(member, duration = null) {
        const userId = member.id;
        const guildId = member.guild.id;
        const key = this._getKey(guildId, userId);
        const muteTime = duration || this.muteDuration;

        try {
            await member.voice.setMute(true, 'Said "six seven"');
            console.log(`Muted ${member.user.username} in ${member.guild.name} for ${muteTime / 1000} seconds`);

            if (this.muteTimeouts.has(key)) {
                clearTimeout(this.muteTimeouts.get(key));
            }

            const timeout = setTimeout(async () => {
                try {
                    const currentMember = await member.guild.members.fetch(userId).catch(() => null);
                    
                    if (currentMember && currentMember.voice.channel && currentMember.voice.serverMute) {
                        await currentMember.voice.setMute(false, 'Mute duration expired');
                        console.log(`Unmuted ${currentMember.user.username} in ${currentMember.guild.name}`);
                    }
                    
                    this.muteTimeouts.delete(key);
                } catch (error) {
                    console.error(`Error unmuting ${member.user.username}:`, error);
                    this.muteTimeouts.delete(key);
                }
            }, muteTime);

            this.muteTimeouts.set(key, timeout);
        } catch (error) {
            console.error(`Error muting ${member.user.username}:`, error);
        }
    }

    async unmuteAllForGuild(guild) {
        const guildId = guild.id;
        const keysToUnmute = [];
        
        for (const [key] of this.muteTimeouts) {
            if (key.startsWith(`${guildId}:`)) {
                keysToUnmute.push(key);
            }
        }

        for (const key of keysToUnmute) {
            const [, userId] = key.split(':');
            try {
                const member = await guild.members.fetch(userId).catch(() => null);
                if (member && member.voice.channel && member.voice.serverMute) {
                    await member.voice.setMute(false, 'Bot leaving server');
                    console.log(`Unmuted ${member.user.username} in ${guild.name} (bot leaving)`);
                }
            } catch (error) {
                console.error(`Error unmuting user ${userId} in ${guild.name}:`, error);
            }
            
            const timeout = this.muteTimeouts.get(key);
            if (timeout) {
                clearTimeout(timeout);
            }
            this.muteTimeouts.delete(key);
        }
    }
}

module.exports = new MuteManager();

