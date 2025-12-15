
import React, { useEffect, useRef } from 'react';
import type { TranscriptEntry, Status } from '../types';
import { BotIcon, UserIcon } from './icons';

interface TranscriptViewProps {
  transcript: TranscriptEntry[];
  status: Status;
}

const ChatBubble: React.FC<{ entry: TranscriptEntry }> = ({ entry }) => {
    const isModel = entry.author === 'model';
    return (
        <div className={`flex items-start gap-4 ${isModel ? '' : 'flex-row-reverse'}`}>
            <div className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${isModel ? 'bg-blue-500/80' : 'bg-gray-600'}`}>
                {isModel ? <BotIcon className="w-6 h-6 text-white" /> : <UserIcon className="w-6 h-6 text-white" />}
            </div>
            <div className={`p-4 rounded-2xl max-w-lg ${isModel ? 'bg-blue-900/50 rounded-bl-none' : 'bg-gray-700 rounded-br-none'}`}>
                <p className="text-gray-200">{entry.text || '...'}</p>
            </div>
        </div>
    );
};


export const TranscriptView: React.FC<TranscriptViewProps> = ({ transcript, status }) => {
    const endOfMessagesRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [transcript]);

    if (status === 'idle' || (status === 'connecting' && transcript.length === 0)) {
        return (
            <div className="h-full flex flex-col items-center justify-center text-center text-gray-500">
                <BotIcon className="w-16 h-16 mb-4 text-gray-600"/>
                <h2 className="text-2xl font-semibold text-gray-400">Ready to Chat</h2>
                <p className="mt-2">Tap the microphone button below to start a conversation.</p>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {transcript.map((entry, index) => (
                <ChatBubble key={index} entry={entry} />
            ))}
            <div ref={endOfMessagesRef} />
        </div>
    );
};
