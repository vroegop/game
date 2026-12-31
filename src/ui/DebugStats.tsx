import { useEffect, useState } from 'react';
import { debugInfo } from '../app/debug';

export function DebugStats() {
  const [info, setInfo] = useState({ ...debugInfo });
  useEffect(() => {
    const timer = window.setInterval(() => setInfo({ ...debugInfo }), 500);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <pre className="debug">
      {`${info.fps} fps  worst ${info.worstMs} ms\n${info.drawCalls} draws  ${Math.round(info.triangles / 1000)}k tris  @${info.pixelRatio}x${info.light ? '  light' : ''}`}
    </pre>
  );
}
