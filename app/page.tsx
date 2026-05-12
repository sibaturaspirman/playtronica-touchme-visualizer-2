'use client';

import FluidVisualizer from '@/components/fluid-visualizer';
import { useMidi } from '@/hooks/use-midi';
import { useSynth } from '@/hooks/use-synth';

export default function Home() {
  const { midiReady, error, activeNotes } = useMidi();
  
  // Play sound when activeNotes changes
  useSynth(activeNotes);

  return (
    <main className="relative min-h-screen w-full bg-[#050505] text-white font-sans overflow-hidden">
      <FluidVisualizer notes={activeNotes} />
      
      <div className="absolute inset-0 p-10 z-10 pointer-events-none flex flex-col justify-between">
        <div className="w-full flex justify-between items-start">
          <div className="bg-white/5 backdrop-blur-md border border-white/10 p-5 rounded-xl">
            <div className="font-mono text-[12px] tracking-widest uppercase text-[#00F0FF] [text-shadow:0_0_10px_rgba(0,240,255,0.5)] mb-1">Input Source</div>
            <h1 className="text-2xl font-bold tracking-tight mb-2">Flowing Visualizer</h1>
            {error ? (
              <p className="text-red-400 font-mono text-xs max-w-sm">{error}</p>
            ) : (
              <p className="font-mono text-xs opacity-50 max-w-md">
                {midiReady 
                  ? "MIDI Device connected! Touch your Playtronica device or use keys (A, W, S, E, D, F, G...) to interact." 
                  : "Waiting for MIDI device... Please ensure Playtronica is connected. You can also use Keyboard (A, S, D, F...) to test."}
              </p>
            )}
          </div>
          
          <div className="bg-white/5 backdrop-blur-md border border-white/10 p-5 rounded-xl text-right">
            <div className="font-mono text-[12px] tracking-widest uppercase text-[#00F0FF] [text-shadow:0_0_10px_rgba(0,240,255,0.5)] mb-1">Active Notes</div>
            <div className="text-3xl font-bold text-[#FF1CF7] [text-shadow:0_0_10px_rgba(255,28,247,0.5)]">
              {activeNotes.length === 0 ? '--' : activeNotes.map(n => n.note).join(', ')}
            </div>
          </div>
        </div>
        
        <div className="w-full flex justify-end items-end">
          <div className="bg-white/5 backdrop-blur-md border border-white/10 p-5 rounded-xl">
            <div className="font-mono text-[12px] tracking-widest uppercase text-[#00F0FF] [text-shadow:0_0_10px_rgba(0,240,255,0.5)]">Status</div>
            <div className="flex items-center gap-2 mt-1">
               <div className={`w-3 h-3 rounded-full ${activeNotes.length > 0 ? 'bg-[#22c55e] shadow-[0_0_10px_#22c55e]' : 'bg-red-500 shadow-[0_0_10px_red]'}`}></div>
               <div className="text-lg uppercase font-bold tracking-tighter">
                 {activeNotes.length > 0 ? 'Active' : 'Idle'}
               </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
