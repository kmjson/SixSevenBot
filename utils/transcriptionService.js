const { pipeline } = require('@xenova/transformers');

class TranscriptionService {
    constructor() {
        this.pipeline = null;
        this.audioBuffers = new Map();
        this.transcriptionInterval = 3000;
        this.bufferDuration = 10000;
        this.minAudioBytes = 96000;
        this.intervals = new Map();
        this.modelLoading = false;
        this.modelLoaded = false;
        
        // Initialize the local Whisper model
        this.initializeModel();
    }

    _getKey(guildId, userId) {
        return `${guildId}:${userId}`;
    }

    async initializeModel() {
        if (this.modelLoading || this.modelLoaded) {
            return;
        }
        
        this.modelLoading = true;
        console.log('Loading local Whisper model (this may take a minute on first run)...');
        
        try {
            this.pipeline = await pipeline(
                'automatic-speech-recognition',
                'Xenova/whisper-tiny',
                {
                    device: 'cpu',
                    dtype: 'q8',
                }
            );
            this.modelLoaded = true;
            this.modelLoading = false;
            console.log('Local Whisper model loaded successfully!');
        } catch (error) {
            console.error('Error loading Whisper model:', error);
            this.modelLoading = false;
        }
    }

    addAudioChunk(guildId, userId, audioChunk, onTranscription) {
        const key = this._getKey(guildId, userId);
        if (!this.audioBuffers.has(key)) {
            this.audioBuffers.set(key, {
                chunks: [],
                lastActivity: Date.now(),
                startTime: Date.now()
            });
        }

        const buffer = this.audioBuffers.get(key);
        buffer.chunks.push(audioChunk);
        buffer.lastActivity = Date.now();

        if (onTranscription && !buffer.onTranscription) {
            buffer.onTranscription = onTranscription;
        }

        if (!this.intervals.has(key)) {
            this.startTranscriptionInterval(guildId, userId, buffer.onTranscription);
        }
    }

    startTranscriptionInterval(guildId, userId, onTranscription) {
        const key = this._getKey(guildId, userId);
        const interval = setInterval(async () => {
            const buffer = this.audioBuffers.get(key);
            if (!buffer) {
                clearInterval(interval);
                this.intervals.delete(key);
                return;
            }

            const timeSinceLastActivity = Date.now() - buffer.lastActivity;
            const timeSinceStart = Date.now() - buffer.startTime;
            const totalBytes = buffer.chunks.length > 0 ? Buffer.concat(buffer.chunks).length : 0;
            const hasEnoughData = totalBytes >= this.minAudioBytes;
            const shouldTranscribe = hasEnoughData && (timeSinceStart >= this.bufferDuration || (timeSinceLastActivity > 3000 && totalBytes >= this.minAudioBytes));
            
            if (shouldTranscribe && buffer.chunks.length > 0) {
                const transcription = await this.transcribeBuffer(guildId, userId);
                if (transcription && transcription.trim().length > 0 && onTranscription) {
                    onTranscription(userId, transcription);
                }
            }
        }, this.transcriptionInterval);

        this.intervals.set(key, interval);
    }

    async transcribeBuffer(guildId, userId) {
        const key = this._getKey(guildId, userId);
        const buffer = this.audioBuffers.get(key);
        if (!buffer || buffer.chunks.length === 0) {
            return;
        }

        if (!this.modelLoaded) {
            if (this.modelLoading) return;
            await this.initializeModel();
            if (!this.modelLoaded) return;
        }

        const audioData = Buffer.concat(buffer.chunks);

        if (audioData.length < this.minAudioBytes) {
            return;
        }

        buffer.chunks = [];
        buffer.startTime = Date.now();

        try {
            const totalSamples = audioData.length / 2;
            const stereoFrames = totalSamples / 2;
            
            const mono48k = new Float32Array(stereoFrames);
            for (let i = 0; i < stereoFrames; i++) {
                const left = audioData.readInt16LE(i * 4) / 32768.0;
                const right = audioData.readInt16LE(i * 4 + 2) / 32768.0;
                mono48k[i] = (left + right) / 2.0;
            }
            
            const mono16k = new Float32Array(Math.floor(mono48k.length / 3));
            for (let i = 0; i < mono16k.length; i++) {
                mono16k[i] = mono48k[i * 3];
            }
            
            const result = await this.pipeline(mono16k, {
                language: 'en',
                task: 'transcribe',
                return_timestamps: false,
            });
            
            const transcription = result.text.trim();
            if (transcription.length > 0) {
                return transcription;
            }
        } catch (error) {
            console.error(`Error transcribing audio for user ${userId} in guild ${guildId}:`, error.message || error);
        }

        return null;
    }

    async processAudioStream(guildId, userId, audioChunk, onTranscription) {
        this.addAudioChunk(guildId, userId, audioChunk, onTranscription);
    }

    stopListening(guildId, userId) {
        const key = this._getKey(guildId, userId);
        if (this.intervals.has(key)) {
            clearInterval(this.intervals.get(key));
            this.intervals.delete(key);
        }
        this.audioBuffers.delete(key);
    }

    stopAllForGuild(guildId) {
        for (const [key, interval] of this.intervals) {
            if (key.startsWith(`${guildId}:`)) {
                clearInterval(interval);
                this.intervals.delete(key);
                this.audioBuffers.delete(key);
            }
        }
    }

    stopAll() {
        for (const [key, interval] of this.intervals) {
            clearInterval(interval);
        }
        this.intervals.clear();
        this.audioBuffers.clear();
    }
}

module.exports = new TranscriptionService();
