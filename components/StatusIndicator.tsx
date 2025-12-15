
import React from 'react';
import type { Status } from '../types';

interface StatusIndicatorProps {
  status: Status;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status }) => {
  const statusConfig = {
    idle: { text: 'Idle', color: 'bg-gray-500' },
    connecting: { text: 'Connecting...', color: 'bg-yellow-500 animate-pulse' },
    listening: { text: 'Listening', color: 'bg-green-500 animate-pulse' },
    speaking: { text: 'Speaking', color: 'bg-blue-500 animate-pulse' },
    error: { text: 'Error', color: 'bg-red-500' },
  };

  const { text, color } = statusConfig[status];

  return (
    <div className="flex items-center space-x-2">
      <span className={`h-3 w-3 rounded-full ${color}`}></span>
      <span className="text-sm font-medium text-gray-300">{text}</span>
    </div>
  );
};
