
import React, { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveSession, LiveServerMessage, Modality, Blob } from '@google/genai';
import { decode, decodeAudioData, createBlob, resampleBuffer } from './services/audioUtils';
import type { Status, TranscriptEntry } from './types';
import { ControlButton } from './components/ControlButton';
import { StatusIndicator } from './components/StatusIndicator';
import { TranscriptView } from './components/TranscriptView';

const App: React.FC = () => {
  const [status, setStatus] = useState<Status>('idle');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const userInputBufferRef = useRef<string>('');
  const modelOutputBufferRef = useRef<string>('');

  const stopConversation = useCallback(async () => {
    setStatus('idle');
    try {
      if (sessionPromiseRef.current) {
        const session = await sessionPromiseRef.current;
        session.close();
        sessionPromiseRef.current = null;
      }
    } catch (e) {
      console.error("Error closing session:", e);
    }
    
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (inputAudioContextRef.current && inputAudioContextRef.current.state !== 'closed') {
      await inputAudioContextRef.current.close();
      inputAudioContextRef.current = null;
    }
    if (outputAudioContextRef.current && outputAudioContextRef.current.state !== 'closed') {
        await outputAudioContextRef.current.close();
        outputAudioContextRef.current = null;
    }
    sourcesRef.current.forEach(source => source.stop());
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const startConversation = useCallback(async () => {
    setError(null);
    setStatus('connecting');
    setTranscript([]);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      // Request audio stream without sample rate constraint to ensure compatibility.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Create AudioContext with default sample rate to match the source stream.
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: "You are a friendly and helpful AI assistant. Keep your responses concise and conversational.",
        },
        callbacks: {
          onopen: () => {
            setStatus('listening');
            const source = inputAudioContextRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = scriptProcessor;
            scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
              const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
              const sourceSampleRate = audioProcessingEvent.inputBuffer.sampleRate;
              
              // Resample the audio to 16kHz as required by Gemini API.
              const resampledData = resampleBuffer(inputData, sourceSampleRate, 16000);

              const pcmBlob: Blob = createBlob(resampledData);
              sessionPromiseRef.current?.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle transcriptions
            if (message.serverContent?.inputTranscription) {
              const text = message.serverContent.inputTranscription.text;
              userInputBufferRef.current += text;
              setTranscript(prev => {
                const last = prev[prev.length - 1];
                if (last && last.author === 'user') {
                  return [...prev.slice(0, -1), { author: 'user', text: userInputBufferRef.current }];
                }
                return [...prev, { author: 'user', text: userInputBufferRef.current }];
              });
            }
            if (message.serverContent?.outputTranscription) {
              const text = message.serverContent.outputTranscription.text;
              modelOutputBufferRef.current += text;
              setTranscript(prev => {
                const last = prev[prev.length - 1];
                if (last && last.author === 'model') {
                  return [...prev.slice(0, -1), { author: 'model', text: modelOutputBufferRef.current }];
                }
                return [...prev, { author: 'model', text: modelOutputBufferRef.current }];
              });
            }
            if(message.serverContent?.turnComplete) {
                userInputBufferRef.current = '';
                modelOutputBufferRef.current = '';
            }

            // Handle audio output
            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData) {
              setStatus('speaking');
              const outputCtx = outputAudioContextRef.current!;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
              const audioBuffer = await decodeAudioData(decode(audioData), outputCtx, 24000, 1);
              const source = outputCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputCtx.destination);
              source.addEventListener('ended', () => {
                sourcesRef.current.delete(source);
                if (sourcesRef.current.size === 0) {
                  setStatus('listening');
                }
              });
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }

            // Handle interruption
            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(source => source.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
              setStatus('listening');
            }
          },
          onclose: () => {
            stopConversation();
          },
          onerror: (e: ErrorEvent) => {
            console.error(e);
            setError('An error occurred during the session. Please try again.');
            stopConversation();
          },
        },
      });
      sessionPromiseRef.current = sessionPromise;

    } catch (err) {
      console.error(err);
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`Failed to start conversation: ${errorMessage}`);
      setStatus('error');
      await stopConversation();
    }
  }, [stopConversation]);

  const handleToggleConversation = () => {
    if (status === 'idle' || status === 'error') {
      startConversation();
    } else {
      stopConversation();
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center p-4 font-sans">
      <div className="w-full max-w-2xl mx-auto flex flex-col h-[90vh] bg-gray-800 rounded-3xl shadow-2xl overflow-hidden border border-gray-700">
        <header className="p-4 border-b border-gray-700 flex justify-between items-center">
          <h1 className="text-xl font-bold text-gray-200">Conversational AI</h1>
          <StatusIndicator status={status} />
        </header>
        
        <main className="flex-1 p-6 overflow-y-auto">
          <TranscriptView transcript={transcript} status={status} />
        </main>
        
        {error && <div className="p-4 bg-red-800/50 text-red-300 text-center text-sm">{error}</div>}

        <footer className="p-6 flex flex-col items-center justify-center border-t border-gray-700 bg-gray-800/50">
          <ControlButton status={status} onClick={handleToggleConversation} />
          <p className="text-xs text-gray-500 mt-4">
            Tap the icon to start or stop the conversation.
          </p>
        </footer>
      </div>
    </div>
  );
};

export default App;
