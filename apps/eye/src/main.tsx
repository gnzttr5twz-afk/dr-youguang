import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ThemeProvider } from './theme';
import './styles.css';

class Boundary extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { message: error.message || '畫面發生問題' };
  }

  render() {
    if (this.state.message) {
      return (
        <div className="home">
          <h1>畫面需要重新整理</h1>
          <p>{this.state.message}</p>
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            重新整理
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <Boundary>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </Boundary>,
  );
}
