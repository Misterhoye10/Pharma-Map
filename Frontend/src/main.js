import './style.css';
import { renderLayout } from './components/layout.js';
import { startRouter } from './router.js';

renderLayout(document.querySelector('#app'));
startRouter();
