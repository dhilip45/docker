import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { envProblem } from './api.js';

// Required configuration comes from environment variables only; show what is missing instead of starting half-configured.
const ConfigError = ({ text }) => (
  <div className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
    <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-card">
      <h1 className="text-lg font-semibold">Configuration error</h1>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
    </div>
  </div>
);

createRoot(document.getElementById('root')).render(envProblem ? <ConfigError text={envProblem} /> : <App />);
