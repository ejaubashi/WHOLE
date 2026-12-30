import '@fontsource/bodoni-moda/latin-500.css';
import '@fontsource-variable/manrope';
import { QuarterTurn } from '@/turn/QuarterTurn';
import './quarter.css';

export const metadata = {
  title: 'WHOLE — A Quarter Turn',
  description: 'Turn thirteen glass ribbons from the letter O to the seven rings of WHOLE.',
};

export default function Home() {
  return <QuarterTurn />;
}
