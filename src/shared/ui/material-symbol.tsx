import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Google Material Symbols Outlined, FILL=0, GRAD=0, optical size 24.
// Save is the light (wght 200) static outline from the pinned Iconify Google-derived collection.
// The other glyphs are the regular (wght 400) original 24px SVG paths from Google's pinned repository.
// Source revisions and verification limitations: ../assets/material-symbols/README.md.
const symbols = {
  save: {
    weight: 200, viewBox: '0 0 24 24',
    d: 'M20 7.423v10.962q0 .69-.462 1.153T18.384 20H5.616q-.691 0-1.153-.462T4 18.384V5.616q0-.691.463-1.153T5.616 4h10.961zm-1 .427L16.15 5H5.616q-.27 0-.443.173T5 5.616v12.769q0 .269.173.442t.443.173h12.769q.269 0 .442-.173t.173-.443zm-5.587 8.102q.587-.586.587-1.414t-.587-1.413T12 12.539t-1.413.586T10 14.538t.587 1.414t1.413.586t1.414-.586M6.768 9.769h7.423v-3H6.77zM5 7.85V19V5z',
  },
  calendar_month: {
    weight: 400, viewBox: '0 -960 960 960',
    d: 'M200-80q-33 0-56.5-23.5T120-160v-560q0-33 23.5-56.5T200-800h40v-80h80v80h320v-80h80v80h40q33 0 56.5 23.5T840-720v560q0 33-23.5 56.5T760-80H200Zm0-80h560v-400H200v400Zm0-480h560v-80H200v80Zm0 0v-80 80Zm280 240q-17 0-28.5-11.5T440-440q0-17 11.5-28.5T480-480q17 0 28.5 11.5T520-440q0 17-11.5 28.5T480-400Zm-160 0q-17 0-28.5-11.5T280-440q0-17 11.5-28.5T320-480q17 0 28.5 11.5T360-440q0 17-11.5 28.5T320-400Zm320 0q-17 0-28.5-11.5T600-440q0-17 11.5-28.5T640-480q17 0 28.5 11.5T680-440q0 17-11.5 28.5T640-400ZM480-240q-17 0-28.5-11.5T440-280q0-17 11.5-28.5T480-320q17 0 28.5 11.5T520-280q0 17-11.5 28.5T480-240Zm-160 0q-17 0-28.5-11.5T280-280q0-17 11.5-28.5T320-320q17 0 28.5 11.5T360-280q0 17-11.5 28.5T320-240Zm320 0q-17 0-28.5-11.5T600-280q0-17 11.5-28.5T640-320q17 0 28.5 11.5T680-280q0 17-11.5 28.5T640-240Z',
  },
  payments: {
    weight: 400, viewBox: '0 -960 960 960',
    d: 'M560-440q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35ZM280-320q-33 0-56.5-23.5T200-400v-320q0-33 23.5-56.5T280-800h560q33 0 56.5 23.5T920-720v320q0 33-23.5 56.5T840-320H280Zm80-80h400q0-33 23.5-56.5T840-480v-160q-33 0-56.5-23.5T760-720H360q0 33-23.5 56.5T280-640v160q33 0 56.5 23.5T360-400Zm440 240H120q-33 0-56.5-23.5T40-240v-440h80v440h680v80ZM280-400v-320 320Z',
  },
  text_fields_alt: {
    weight: 400, viewBox: '0 -960 960 960',
    d: 'M80-120v-80h800v80H80Zm680-160v-560h60v560h-60Zm-600 0 210-560h100l210 560h-96l-50-144H308l-52 144h-96Zm176-224h168l-82-232h-4l-82 232Z',
  },
} as const;

export type MaterialSymbolName = keyof typeof symbols;

/** Draw a local static outline; callers own size and semantic color, not the glyph weight. */
export function MaterialSymbol({ name, size, color }: {
  name: MaterialSymbolName; size: number; color: ColorValue;
}) {
  const symbol = symbols[name];
  return <Svg accessible={false} width={size} height={size} viewBox={symbol.viewBox}>
    <Path d={symbol.d} fill={color} />
  </Svg>;
}
