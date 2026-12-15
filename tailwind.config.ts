import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';

/**
 * Design tokens de `ui_blueprint.md` v1.1 (sección 1). Valores HEX verificados por contraste WCAG 2.1 (59 pares, 0 fallos).
 * Colores de dominio (owner-1..8 y semáforo) se mantienen con sus tonos semánticos; los colores de marca viven aquí.
 */
// Valores que se repiten en colores y degradados (un solo lugar, REQ-VIS19-002).
const MIDNIGHT = '#121623';
const FOREST = '#1F3D36';

const config: Config = {
  content: ['./index.html', './admin.html', './src/presentation/web/**/*.{ts,tsx}', './src/presentation/admin/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta oficial Tipi (D10-02, REQ-TIP10-003): ÚNICO lugar de los valores. Regla de Neo (Terracota, opción a): `terracota` solo en acentos
        // decorativos, títulos grandes (>= 24 px, o 18.66 px en negrita), íconos grandes y el anillo de foco; NUNCA en texto normal, enlaces ni botones con etiqueta normal.
        primary: { DEFAULT: FOREST, hover: '#16302A' },
        // `cream` queda SOLO como color de TEXTO sobre fondos oscuros (botón primario y distintivos); como superficie quedó retirada en 024 (T4063/T4065 lo vigila).
        cream: '#EFE8D8',
        terracota: '#C4552D',
        // Feature 019 (REQ-VIS19-002, ui_blueprint v3.0 V2; D19-T1/D19-T2 con los valores por defecto): paleta de los drafts de Superdesign. Un solo lugar para los hex.
        // `forest` es el mismo Bosque de `primary` (alias para los degradados); `terracota-soft` (draft 1) solo en acentos decorativos, nunca en texto ni controles.
        midnight: MIDNIGHT,
        forest: FOREST,
        lime: '#C5F35A',
        clay: '#F4EFE8',
        'terracota-soft': '#D97757',
        hairline: '#E2E8F0',
        // Admin (draft 12): conserva sus nombres de token; solo el fondo y el tinte de pradera difieren de la web.
        'admin-cream': '#FAF9F6',
        'admin-meadow': '#E9F1EF',
        // Derivados del Bosque y la Crema (sin colores de marca nuevos).
        secondary: '#2F5248',
        accent: { DEFAULT: '#E0D6BD', soft: '#F6F1E4' },
        sky: '#F7F3E8',
        meadow: '#E8E6D5',
        'surface-solid': '#ffffff',
        'text-primary': '#14231F',
        'text-muted': '#475569',
        'border-strong': '#64748b',
        danger: '#b91c1c',
        pastel: { mint: '#DCE8DD', sky: '#dbeafe' },
        // Feature 024 (Bloque H, T4062; tokens aprobados de claude/prototipos-024-bloque-h/tokens.md): superficies sin crema. Panel blanco con borde `border-panel`; cuadro interior `surface-sunken`; aviso ámbar consolidado.
        'surface-sunken': '#F1F5F9',
        'border-panel': '#CBD5E1',
        'border-disabled': '#94A3B8',
        aviso: { bg: '#FFFBEB', border: '#B45309', text: '#451A03' },
        owner: {
          1: '#1d4ed8',
          2: '#047857',
          3: '#b91c1c',
          4: '#7e22ce',
          5: '#b45309',
          6: '#0f766e',
          7: '#be185d',
          8: '#4338ca',
        },
      },
      // Draft 2 (019, T2627): entrada suave del formulario de acceso (0,4 s); `motion-reduce:animate-none` la apaga.
      keyframes: { 'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } } },
      animation: { 'fade-in': 'fade-in 0.4s ease-out both' },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        display: ['"Tipi Display"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      // Tipografía (REQ-VIS19-001): solo Inter 400/600 y Tipi Display 800. Los pesos intermedios y altos se mapean a 600 (énfasis); los titulares toman 800 de `.font-display` y h1..h6 (styles.css).
      fontWeight: {
        medium: '600',
        bold: '600',
        extrabold: '600',
        black: '600',
      },
      // Radios de los drafts (V2): hero 3rem, tarjetas y paneles 2.5rem, bloques internos 2rem.
      // 020 (T2737, REQ-RSP20-005): radios, relleno de tarjeta y titular de la ficha salen de variables CSS de `styles.css` (:root) que bajan un poco en < 768 px; el cuerpo (>= 14 px) y el área táctil (>= 44 px) no se tocan.
      borderRadius: {
        hero: 'var(--radius-hero)',
        panel: 'var(--radius-panel)',
        block: 'var(--radius-block)',
      },
      spacing: {
        card: 'var(--space-card)',
        'card-lg': 'var(--space-card-lg)',
      },
      fontSize: {
        'pet-title': ['var(--text-pet-title)', { lineHeight: '1' }],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(15, 23, 42, 0.1)',
        hero: '0 25px 50px -12px rgba(18, 22, 35, 0.2)',
        admin: '0 4px 20px -2px rgba(18, 22, 35, 0.05)',
      },
      // Degradados cálidos de los drafts (V2), sin imágenes de terceros.
      backgroundImage: {
        'hero-gradient': `linear-gradient(135deg, ${MIDNIGHT} 0%, ${FOREST} 100%)`,
        'hero-gradient-radial': `radial-gradient(circle at top right, ${FOREST}, ${MIDNIGHT} 70%)`,
        'page-gradient': 'linear-gradient(180deg, #F9F7F2 0%, #F4EFE8 55%, #F2EEE3 100%)',
      },
      minHeight: {
        touch: '3rem',
        // Mínimo táctil de WCAG 2.5.5 / REQ-RSP20-005 (44 px), para controles compactos.
        'touch-min': '2.75rem',
      },
    },
  },
  plugins: [
    // Feature 024 (T4062): UNA sola fuente de las clases de superficie, campo y aviso (REQ-UXS24-002, REQ-UXS24-003). Los componentes solo componen estas clases.
    plugin(({ addComponents, theme }) => {
      const color = (path: string): string => String(theme(`colors.${path}`));
      addComponents({
        // Panel: blanco, borde 1 px decorativo.
        '.panel-box': { backgroundColor: color('surface-solid'), border: `1px solid ${color('border-panel')}`, borderRadius: '1rem' },
        // Cuadro interior neutro frío sobre un panel blanco (contraseña temporal, detalle, nota).
        '.inset-box': { backgroundColor: color('surface-sunken'), border: `1px solid ${color('border-panel')}`, borderRadius: '0.75rem' },
        // Caja de confirmación: blanca con borde de 2 px que se distingue sin color (WCAG 1.4.11).
        '.confirm-box': { backgroundColor: color('surface-solid'), border: `2px solid ${color('border-strong')}`, borderRadius: '0.75rem' },
        // Campo de texto: blanco, borde 1 px, 48 px de alto, foco terracota de 3 px, error con borde de 2 px (más icono y texto en el mensaje), deshabilitado frío.
        '.field': {
          minHeight: '3rem',
          width: '100%',
          backgroundColor: color('surface-solid'),
          color: color('text-primary'),
          border: `1px solid ${color('border-strong')}`,
          borderRadius: '0.75rem',
          padding: '0.5rem 0.75rem',
          '&::placeholder': { color: color('text-muted') },
          '&:focus-visible': { outline: `3px solid ${color('terracota')}`, outlineOffset: '2px' },
          '&[aria-invalid="true"]': { border: `2px solid ${color('danger')}` },
          '&:disabled': { backgroundColor: color('surface-sunken'), borderColor: color('border-disabled'), color: color('text-muted'), cursor: 'not-allowed' },
        },
        // Aviso ámbar (advertencia): borde de 2 px, fondo ámbar muy claro y texto casi negro; siempre con icono y título (doble codificación).
        '.aviso': { backgroundColor: color('aviso.bg'), border: `2px solid ${color('aviso.border')}`, borderRadius: '0.75rem', color: color('aviso.text') },
      });
    }),
  ],
};

export default config;
