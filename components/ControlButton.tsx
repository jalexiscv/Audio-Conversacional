
import React from 'react';
import type { Status } from '../types';
import { MicrophoneIcon, StopIcon } from './icons';

interface ControlButtonProps {
  status: Status;
  onClick: () => void;
}

export const ControlButton: React.FC<ControlButtonProps> = ({ status, onClick }) => {
  const isRecording = status === 'listening' || status === 'speaking' || status === 'connecting';

  const baseClasses = "rounded-full p-6 flex items-center justify-center transition-all duration-300 ease-in-out focus:outline-none focus:ring-4";
  const colorClasses = isRecording
    ? "bg-red-500 hover:bg-red-600 focus:ring-red-500/50 text-white"
    : "bg-blue-500 hover:bg-blue-600 focus:ring-blue-500/50 text-white";
  const iconSize = "h-8 w-8";

  let icon = <MicrophoneIcon className={iconSize} />;
  if (isRecording) {
    icon = <StopIcon className={iconSize} />;
  }
  
  return (
    <button
      onClick={onClick}
      disabled={status === 'connecting'}
      className={`${baseClasses} ${colorClasses}`}
      aria-label={isRecording ? "Stop conversation" : "Start conversation"}
    >
      {icon}
    </button>
  );
};
