
class SoundService {
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    // Lazy init in methods to handle browser autoplay policies
  }

  private initAudio() {
    if (typeof window !== 'undefined' && !this.audioContext) {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.masterGain = this.audioContext.createGain();
      this.masterGain.gain.value = 0.3; // Default volume
      this.masterGain.connect(this.audioContext.destination);
    }
    
    // Resume context if suspended (common browser policy)
    if (this.audioContext && this.audioContext.state === 'suspended') {
        this.audioContext.resume();
    }
  }

  private createOscillator(type: OscillatorType, freq: number, duration: number, startTime: number = 0) {
    this.initAudio();
    if (!this.audioContext || !this.masterGain) return;
    const osc = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.audioContext.currentTime + startTime);
    
    gain.gain.setValueAtTime(0.5, this.audioContext.currentTime + startTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start(this.audioContext.currentTime + startTime);
    osc.stop(this.audioContext.currentTime + startTime + duration);
  }

  private createNoise(duration: number) {
    this.initAudio();
    if (!this.audioContext || !this.masterGain) return;
    const bufferSize = this.audioContext.sampleRate * duration;
    const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.audioContext.createBufferSource();
    noise.buffer = buffer;
    
    const noiseFilter = this.audioContext.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 1000;

    const gain = this.audioContext.createGain();
    gain.gain.setValueAtTime(0.5, this.audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);

    noise.connect(noiseFilter);
    noiseFilter.connect(gain);
    gain.connect(this.masterGain);
    
    noise.start();
  }

  playClick() {
    this.createOscillator('sine', 800, 0.05);
  }

  playPlacement() {
    this.createOscillator('square', 400, 0.1);
    this.createOscillator('sine', 600, 0.1, 0.05);
  }

  playRotate() {
    this.createOscillator('triangle', 300, 0.1);
  }

  playDelete() {
    this.createOscillator('sawtooth', 150, 0.2);
  }

  playLaunch() {
    this.initAudio();
    if (!this.audioContext || !this.masterGain) return;
    
    const osc = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();
    
    osc.frequency.setValueAtTime(600, this.audioContext.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.audioContext.currentTime + 0.5);
    
    gain.gain.setValueAtTime(0.2, this.audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.audioContext.currentTime + 0.5);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start();
    osc.stop(this.audioContext.currentTime + 0.5);
  }

  playExplosion() {
    this.createNoise(0.8);
    this.createOscillator('sawtooth', 50, 0.5);
  }

  playSplash() {
    this.createNoise(0.4);
    // Higher filter for splash by adding a high tone
    this.createOscillator('triangle', 100, 0.3); 
  }

  playSunk() {
    this.createOscillator('sawtooth', 100, 1.5);
    this.createOscillator('sine', 50, 2.0);
    // Bubbles effect
    let time = 0;
    for(let i=0; i<10; i++) {
        time += Math.random() * 0.2;
        this.createOscillator('sine', 400 + Math.random() * 400, 0.1, time);
    }
  }

  playVictory() {
    [0, 0.2, 0.4, 0.6, 0.8].forEach((t, i) => {
        this.createOscillator('square', 440 + (i*100), 0.3, t);
    });
  }

  speak(text: string) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Cancel previous utterances to avoid queue buildup
      window.speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(text);
      
      // CRITICAL FIX: Keep a reference to the utterance to prevent garbage collection
      // which causes the 'end' event to never fire and speech to stop mid-sentence
      // or subsequent calls to fail in some browsers (Chrome).
      this.currentUtterance = utterance;
      
      utterance.volume = 0.8;
      utterance.rate = 1.1;
      utterance.pitch = 0.9;
      
      // Try to select a "military" sounding voice if available
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice = voices.find(v => 
        (v.name.includes('Google') && v.name.includes('English')) || 
        v.name.includes('Daniel')
      );
      if (preferredVoice) utterance.voice = preferredVoice;

      utterance.onend = () => {
        this.currentUtterance = null;
      };
      
      utterance.onerror = (e) => {
        console.error("Speech synthesis error", e);
        this.currentUtterance = null;
      };

      window.speechSynthesis.speak(utterance);
    }
  }
}

export const soundService = new SoundService();
