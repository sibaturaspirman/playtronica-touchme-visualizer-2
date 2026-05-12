import { useEffect, useState, useRef } from 'react';

export interface MidiNote {
  note: number;
  velocity: number;
}

export function useMidi() {
  const [midiReady, setMidiReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeNotes, setActiveNotes] = useState<MidiNote[]>([]);
  const activeNotesMap = useRef<Map<number, number>>(new Map());

  // Helper to map keyboard keys to MIDI notes
  const keyboardToMidi: Record<string, number> = {
    'a': 60, 'w': 61, 's': 62, 'e': 63, 'd': 64, 'f': 65,
    't': 66, 'g': 67, 'y': 68, 'h': 69, 'u': 70, 'j': 71, 'k': 72
  };

  const updateState = () => {
    setActiveNotes(Array.from(activeNotesMap.current.entries()).map(([note, velocity]) => ({
      note,
      velocity,
    })));
  };

  useEffect(() => {
    let midiAccess: WebMidi.MIDIAccess | null = null;

    const onMIDIMessage = (event: any) => {
      const [status, data1, data2] = event.data;
      const command = status >> 4;
      const note = data1;
      const velocity = data2;

      // Note On
      if (command === 9) {
        if (velocity > 0) {
          activeNotesMap.current.set(note, velocity);
        } else {
          activeNotesMap.current.delete(note);
        }
        updateState();
      }
      // Note Off
      else if (command === 8) {
        activeNotesMap.current.delete(note);
        updateState();
      }
    };

    if (typeof navigator !== 'undefined' && navigator.requestMIDIAccess) {
      navigator.requestMIDIAccess()
        .then((access) => {
          midiAccess = access;
          setMidiReady(true);
          const inputs = access.inputs.values();
          for (let input = inputs.next(); input && !input.done; input = inputs.next()) {
            input.value.onmidimessage = onMIDIMessage;
          }
          
          access.onstatechange = (e: any) => {
             if (e.port.state === 'connected' && e.port.type === 'input') {
                 e.port.onmidimessage = onMIDIMessage;
             }
          }
        })
        .catch((err) => {
          console.error("MIDI Access Error:", err);
          setError('Could not access MIDI devices. Please ensure you have given permission and a device is connected.');
        });
    } else {
      setError('Web MIDI API is not supported in this browser. Try Chrome or Edge.');
    }

    // Keyboard Fallback
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const note = keyboardToMidi[e.key.toLowerCase()];
      if (note) {
        activeNotesMap.current.set(note, 100); // Default velocity
        updateState();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const note = keyboardToMidi[e.key.toLowerCase()];
      if (note) {
        activeNotesMap.current.delete(note);
        updateState();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  return { midiReady, error, activeNotes };
}
