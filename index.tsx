import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

interface ErrorBoundaryProps {
  children?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  // Explicitly declare state to satisfy TS
  public state: ErrorBoundaryState;
  // Explicitly declare props to satisfy TS if inheritance isn't picked up
  public props: ErrorBoundaryProps;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-screen bg-slate-50 p-6 text-center">
            <div className="bg-white p-8 rounded-2xl shadow-xl border border-red-100 max-w-md">
                <i className="fas fa-exclamation-triangle text-4xl text-red-400 mb-4"></i>
                <h2 className="text-xl font-bold text-gray-800 mb-2">Algo salió mal</h2>
                <p className="text-gray-600 text-sm mb-4">
                    La aplicación encontró un error inesperado (posiblemente falta de memoria o almacenamiento).
                </p>
                <div className="bg-gray-100 p-2 rounded text-[10px] text-left overflow-auto max-h-32 mb-4 font-mono text-gray-500">
                    {this.state.error?.message}
                </div>
                <button 
                    onClick={() => {
                        localStorage.removeItem('chat_history'); // Clear history as it's often the culprit
                        window.location.reload();
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-6 rounded-lg transition"
                >
                    Reiniciar y Limpiar Caché
                </button>
            </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
        <App />
    </ErrorBoundary>
  </React.StrictMode>
);