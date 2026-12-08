/**
 * Página `/sugerencias` (022, Bloque F, #34, T3315; REQ-SUG22-001, REQ-SUG22-010): cabecera del portal y la pantalla de sugerencias. Con la función apagada (404 uniforme del servidor) la
 * sección no existe: la página devuelve a Mascotas sin mostrar nada. La entrada de la barra («Sugerencias», entre «Respaldo» y «Acerca de») la decide `AppShell` con la misma consulta.
 *
 * @implements REQ-SUG22-001, REQ-SUG22-010
 */
import { useNavigate } from 'react-router-dom';
import { BackLink } from '../components/BackNav.tsx';
import { HERO_BUBBLE, HERO_TITLE, PortalHero } from '../components/PortalHero.tsx';
import { Icon } from '../components/icons.tsx';
import { SuggestionsScreen } from '../components/SuggestionsScreen.tsx';

export function SuggestionsPage(): JSX.Element {
  const navigate = useNavigate();
  return (
    <div className="grid min-w-0 gap-4">
      <BackLink to="/">Volver a Mascotas</BackLink>
      <PortalHero
        heading={<h1 className={HERO_TITLE}>Sugerencias</h1>}
        description="Cuéntanos qué te gustaría ver en Tipi."
        bubble={
          <span className={`${HERO_BUBBLE} inline-flex items-center gap-1.5`}>
            <Icon name="lightbulb" className="h-3.5 w-3.5" />
            Tu opinión
          </span>
        }
      />
      <SuggestionsScreen onDisabled={() => navigate('/', { replace: true })} />
    </div>
  );
}
