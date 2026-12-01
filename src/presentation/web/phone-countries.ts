/**
 * Dataset estatico de paises para el selector de indicativo (Feature 017, Bloque F, T2362; research R-1; REQ-UXC17-002, REQ-UXC17-003, EDGE-017-007; NFR-017-003: sin dependencia nueva).
 * Fuente: ISO 3166-1 alfa-2 (249 codigos) con el codigo de pais de ITU-T E.164 (sin codigos de area). Nombres en espanol. Fecha de corte: 2026-12-01.
 * `primary` marca el pais canonico de un indicativo compartido (p. ej. +1 EE. UU., +7 Rusia, +44 Reino Unido): al recargar un E.164 guardado, `splitE164` devuelve ese pais.
 * Modulo puro: sin red, reloj ni DOM. La validacion del numero sigue siendo del dominio (`ERR-QR12-PHONE-INVALID`).
 *
 * @implements REQ-UXC17-002, REQ-UXC17-003, EDGE-017-007
 */
export interface CountryRow {
  readonly id: string;
  readonly name: string;
  /** Codigo de pais E.164 sin `+`. */
  readonly dial: string;
  /** Pais canonico cuando varios comparten el indicativo. */
  readonly primary?: true;
}

type Raw = readonly [id: string, name: string, dial: string, primary?: true];

const RAW: readonly Raw[] = [
  ['AD', 'Andorra', '376'], ['AE', 'Emiratos Árabes Unidos', '971'], ['AF', 'Afganistán', '93'], ['AG', 'Antigua y Barbuda', '1'], ['AI', 'Anguila', '1'], ['AL', 'Albania', '355'],
  ['AM', 'Armenia', '374'], ['AO', 'Angola', '244'], ['AQ', 'Antártida', '672'], ['AR', 'Argentina', '54'], ['AS', 'Samoa Americana', '1'], ['AT', 'Austria', '43'], ['AU', 'Australia', '61', true],
  ['AW', 'Aruba', '297'], ['AX', 'Islas Åland', '358'], ['AZ', 'Azerbaiyán', '994'], ['BA', 'Bosnia y Herzegovina', '387'], ['BB', 'Barbados', '1'], ['BD', 'Bangladés', '880'], ['BE', 'Bélgica', '32'],
  ['BF', 'Burkina Faso', '226'], ['BG', 'Bulgaria', '359'], ['BH', 'Baréin', '973'], ['BI', 'Burundi', '257'], ['BJ', 'Benín', '229'], ['BL', 'San Bartolomé', '590'], ['BM', 'Bermudas', '1'],
  ['BN', 'Brunéi', '673'], ['BO', 'Bolivia', '591'], ['BQ', 'Bonaire, San Eustaquio y Saba', '599'], ['BR', 'Brasil', '55'], ['BS', 'Bahamas', '1'], ['BT', 'Bután', '975'], ['BV', 'Isla Bouvet', '47'],
  ['BW', 'Botsuana', '267'], ['BY', 'Bielorrusia', '375'], ['BZ', 'Belice', '501'], ['CA', 'Canadá', '1'], ['CC', 'Islas Cocos', '61'], ['CD', 'República Democrática del Congo', '243'],
  ['CF', 'República Centroafricana', '236'], ['CG', 'Congo', '242'], ['CH', 'Suiza', '41'], ['CI', 'Costa de Marfil', '225'], ['CK', 'Islas Cook', '682'], ['CL', 'Chile', '56'], ['CM', 'Camerún', '237'],
  ['CN', 'China', '86'], ['CO', 'Colombia', '57'], ['CR', 'Costa Rica', '506'], ['CU', 'Cuba', '53'], ['CV', 'Cabo Verde', '238'], ['CW', 'Curazao', '599', true], ['CX', 'Isla de Navidad', '61'],
  ['CY', 'Chipre', '357'], ['CZ', 'Chequia', '420'], ['DE', 'Alemania', '49'], ['DJ', 'Yibuti', '253'], ['DK', 'Dinamarca', '45'], ['DM', 'Dominica', '1'], ['DO', 'República Dominicana', '1'],
  ['DZ', 'Argelia', '213'], ['EC', 'Ecuador', '593'], ['EE', 'Estonia', '372'], ['EG', 'Egipto', '20'], ['EH', 'Sahara Occidental', '212'], ['ER', 'Eritrea', '291'], ['ES', 'España', '34'],
  ['ET', 'Etiopía', '251'], ['FI', 'Finlandia', '358', true], ['FJ', 'Fiyi', '679'], ['FK', 'Islas Malvinas', '500', true], ['FM', 'Micronesia', '691'], ['FO', 'Islas Feroe', '298'], ['FR', 'Francia', '33'],
  ['GA', 'Gabón', '241'], ['GB', 'Reino Unido', '44', true], ['GD', 'Granada', '1'], ['GE', 'Georgia', '995'], ['GF', 'Guayana Francesa', '594'], ['GG', 'Guernsey', '44'], ['GH', 'Ghana', '233'],
  ['GI', 'Gibraltar', '350'], ['GL', 'Groenlandia', '299'], ['GM', 'Gambia', '220'], ['GN', 'Guinea', '224'], ['GP', 'Guadalupe', '590', true], ['GQ', 'Guinea Ecuatorial', '240'], ['GR', 'Grecia', '30'],
  ['GS', 'Islas Georgia del Sur y Sandwich del Sur', '500'], ['GT', 'Guatemala', '502'], ['GU', 'Guam', '1'], ['GW', 'Guinea-Bisáu', '245'], ['GY', 'Guyana', '592'], ['HK', 'Hong Kong', '852'],
  ['HM', 'Islas Heard y McDonald', '672'], ['HN', 'Honduras', '504'], ['HR', 'Croacia', '385'], ['HT', 'Haití', '509'], ['HU', 'Hungría', '36'], ['ID', 'Indonesia', '62'], ['IE', 'Irlanda', '353'],
  ['IL', 'Israel', '972'], ['IM', 'Isla de Man', '44'], ['IN', 'India', '91'], ['IO', 'Territorio Británico del Océano Índico', '246'], ['IQ', 'Irak', '964'], ['IR', 'Irán', '98'], ['IS', 'Islandia', '354'],
  ['IT', 'Italia', '39'], ['JE', 'Jersey', '44'], ['JM', 'Jamaica', '1'], ['JO', 'Jordania', '962'], ['JP', 'Japón', '81'], ['KE', 'Kenia', '254'], ['KG', 'Kirguistán', '996'], ['KH', 'Camboya', '855'],
  ['KI', 'Kiribati', '686'], ['KM', 'Comoras', '269'], ['KN', 'San Cristóbal y Nieves', '1'], ['KP', 'Corea del Norte', '850'], ['KR', 'Corea del Sur', '82'], ['KW', 'Kuwait', '965'], ['KY', 'Islas Caimán', '1'],
  ['KZ', 'Kazajistán', '7'], ['LA', 'Laos', '856'], ['LB', 'Líbano', '961'], ['LC', 'Santa Lucía', '1'], ['LI', 'Liechtenstein', '423'], ['LK', 'Sri Lanka', '94'], ['LR', 'Liberia', '231'],
  ['LS', 'Lesoto', '266'], ['LT', 'Lituania', '370'], ['LU', 'Luxemburgo', '352'], ['LV', 'Letonia', '371'], ['LY', 'Libia', '218'], ['MA', 'Marruecos', '212', true], ['MC', 'Mónaco', '377'],
  ['MD', 'Moldavia', '373'], ['ME', 'Montenegro', '382'], ['MF', 'San Martín (Francia)', '590'], ['MG', 'Madagascar', '261'], ['MH', 'Islas Marshall', '692'], ['MK', 'Macedonia del Norte', '389'],
  ['ML', 'Mali', '223'], ['MM', 'Myanmar', '95'], ['MN', 'Mongolia', '976'], ['MO', 'Macao', '853'], ['MP', 'Islas Marianas del Norte', '1'], ['MQ', 'Martinica', '596'], ['MR', 'Mauritania', '222'],
  ['MS', 'Montserrat', '1'], ['MT', 'Malta', '356'], ['MU', 'Mauricio', '230'], ['MV', 'Maldivas', '960'], ['MW', 'Malaui', '265'], ['MX', 'México', '52'], ['MY', 'Malasia', '60'], ['MZ', 'Mozambique', '258'],
  ['NA', 'Namibia', '264'], ['NC', 'Nueva Caledonia', '687'], ['NE', 'Níger', '227'], ['NF', 'Isla Norfolk', '672', true], ['NG', 'Nigeria', '234'], ['NI', 'Nicaragua', '505'], ['NL', 'Países Bajos', '31'],
  ['NO', 'Noruega', '47', true], ['NP', 'Nepal', '977'], ['NR', 'Nauru', '674'], ['NU', 'Niue', '683'], ['NZ', 'Nueva Zelanda', '64', true], ['OM', 'Omán', '968'], ['PA', 'Panamá', '507'], ['PE', 'Perú', '51'],
  ['PF', 'Polinesia Francesa', '689'], ['PG', 'Papúa Nueva Guinea', '675'], ['PH', 'Filipinas', '63'], ['PK', 'Pakistán', '92'], ['PL', 'Polonia', '48'], ['PM', 'San Pedro y Miquelón', '508'],
  ['PN', 'Islas Pitcairn', '64'], ['PR', 'Puerto Rico', '1'], ['PS', 'Palestina', '970'], ['PT', 'Portugal', '351'], ['PW', 'Palaos', '680'], ['PY', 'Paraguay', '595'], ['QA', 'Catar', '974'],
  ['RE', 'Reunión', '262', true], ['RO', 'Rumanía', '40'], ['RS', 'Serbia', '381'], ['RU', 'Rusia', '7', true], ['RW', 'Ruanda', '250'], ['SA', 'Arabia Saudita', '966'], ['SB', 'Islas Salomón', '677'],
  ['SC', 'Seychelles', '248'], ['SD', 'Sudán', '249'], ['SE', 'Suecia', '46'], ['SG', 'Singapur', '65'], ['SH', 'Santa Elena', '290'], ['SI', 'Eslovenia', '386'], ['SJ', 'Svalbard y Jan Mayen', '47'],
  ['SK', 'Eslovaquia', '421'], ['SL', 'Sierra Leona', '232'], ['SM', 'San Marino', '378'], ['SN', 'Senegal', '221'], ['SO', 'Somalia', '252'], ['SR', 'Surinam', '597'], ['SS', 'Sudán del Sur', '211'],
  ['ST', 'Santo Tomé y Príncipe', '239'], ['SV', 'El Salvador', '503'], ['SX', 'Sint Maarten', '1'], ['SY', 'Siria', '963'], ['SZ', 'Esuatini', '268'], ['TC', 'Islas Turcas y Caicos', '1'], ['TD', 'Chad', '235'],
  ['TF', 'Tierras Australes Francesas', '262'], ['TG', 'Togo', '228'], ['TH', 'Tailandia', '66'], ['TJ', 'Tayikistán', '992'], ['TK', 'Tokelau', '690'], ['TL', 'Timor Oriental', '670'], ['TM', 'Turkmenistán', '993'],
  ['TN', 'Túnez', '216'], ['TO', 'Tonga', '676'], ['TR', 'Turquía', '90'], ['TT', 'Trinidad y Tobago', '1'], ['TV', 'Tuvalu', '688'], ['TW', 'Taiwán', '886'], ['TZ', 'Tanzania', '255'], ['UA', 'Ucrania', '380'],
  ['UG', 'Uganda', '256'], ['UM', 'Islas menores de EE. UU.', '1'], ['US', 'Estados Unidos', '1', true], ['UY', 'Uruguay', '598'], ['UZ', 'Uzbekistán', '998'], ['VA', 'Ciudad del Vaticano', '379'],
  ['VC', 'San Vicente y las Granadinas', '1'], ['VE', 'Venezuela', '58'], ['VG', 'Islas Vírgenes Británicas', '1'], ['VI', 'Islas Vírgenes de EE. UU.', '1'], ['VN', 'Vietnam', '84'], ['VU', 'Vanuatu', '678'],
  ['WF', 'Wallis y Futuna', '681'], ['WS', 'Samoa', '685'], ['YE', 'Yemen', '967'], ['YT', 'Mayotte', '262'], ['ZA', 'Sudáfrica', '27'], ['ZM', 'Zambia', '260'], ['ZW', 'Zimbabue', '263'],
];

export const PHONE_COUNTRY_DATASET: readonly CountryRow[] = RAW.map(([id, name, dial, primary]) => (primary === true ? { id, name, dial, primary } : { id, name, dial }));
