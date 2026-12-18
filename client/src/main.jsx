import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { store } from './lib/app.js';
import './index.css';

const container = document.getElementById('root');

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);

// Tells the inline watchdog in index.html that React took over.
requestAnimationFrame(() => container.setAttribute('data-mounted', '1'));
