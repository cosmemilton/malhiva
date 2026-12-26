import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '../styles/style.css';
import '../styles/theme.css';
import '../styles/inspector.css';
import { EditorPage } from '../pages/EditorPage';

export default function App() {
  return (
    <ReactFlowProvider>
      <EditorPage />
    </ReactFlowProvider>
  );
}
