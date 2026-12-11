import "katex/dist/katex.min.css";
import { BlockMath } from "react-katex";

export default function KatexBlock({ expression }: { expression: string }) {
  return <BlockMath math={expression} />;
}
