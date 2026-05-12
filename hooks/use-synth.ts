import { useEffect, useRef } from 'react';
import { MidiNote } from './use-midi';

interface Voice {
  osc: OscillatorNode;
  gain: GainNode;
}

const mToF = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function useSynth(activeNotes: MidiNote[]) {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const voicesRef = useRef<Map<number, Voice>>(new Map());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx();
      }
    }

    const ctx = audioCtxRef.current;
    if (!ctx) return;

    if (ctx.state === 'suspended' && activeNotes.length > 0) {
      ctx.resume().catch(() => {});
    }

    const currentNotes = new Set(activeNotes.map(n => n.note));
    const voices = voicesRef.current;

    // Fade out and stop removed notes
    for (const [note, voice] of Array.from(voices.entries())) {
      if (!currentNotes.has(note)) {
        voice.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); // quick fade out
        
        // Schedule cleanup
        setTimeout(() => {
          try {
            voice.osc.stop();
            voice.osc.disconnect();
            voice.gain.disconnect();
          } catch (e) {}
        }, 300);
        
        voices.delete(note);
      }
    }

    // Start or update active notes
    activeNotes.forEach(n => {
      if (!voices.has(n.note)) {
        // Create new voice
        const osc = ctx.createOscillator();
        osc.type = 'triangle'; // Smooth synth sound
        osc.frequency.setValueAtTime(mToF(n.note), ctx.currentTime);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        // Open filter more if velocity is higher
        filter.frequency.setValueAtTime(800 + (n.velocity / 127) * 2000, ctx.currentTime);
        filter.Q.value = 3;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, ctx.currentTime);
        
        // Attack
        const targetVolume = (n.velocity / 127) * 0.3; // Max volume per note
        gain.gain.setTargetAtTime(targetVolume, ctx.currentTime, 0.05);

        // Connections
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc.start();
        voices.set(n.note, { osc, gain });
      } else {
        // Update volume/velocity for existing voice if needed
        const voice = voices.get(n.note);
        if (voice) {
          const targetVolume = (n.velocity / 127) * 0.3;
          voice.gain.gain.setTargetAtTime(targetVolume, ctx.currentTime, 0.1);
        }
      }
    });

  }, [activeNotes]);
}
