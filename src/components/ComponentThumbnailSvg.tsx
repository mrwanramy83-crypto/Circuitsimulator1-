import React from 'react';
import { ComponentCategory, ComponentType } from '../types/circuit';

interface ComponentThumbnailSvgProps {
  type: ComponentType;
  category: ComponentCategory;
  shortName: string;
  isDipIc?: boolean;
  pinCount?: number;
}

/**
 * Crisp Tinkercad-style miniature vector illustrations for catalog cards.
 */
export const ComponentThumbnailSvg: React.FC<ComponentThumbnailSvgProps> = ({
  type,
  category,
  shortName,
  isDipIc,
  pinCount = 8,
}) => {
  // 1. Resistors (Through-hole, Thermistor, LDR) & Fuse
  if (type === 'RESISTOR' || type === 'THERMISTOR' || type === 'LDR' || type === 'FUSE_GLASS') {
    const bodyFill =
      type === 'THERMISTOR' ? '#0EA5E9' : type === 'LDR' ? '#D97706' : '#E7C697';
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <line x1="6" y1="24" x2="74" y2="24" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
        {type === 'LDR' ? (
          <>
            <circle cx="40" cy="24" r="13" fill="#B45309" stroke="#F59E0B" strokeWidth="1.5" />
            <path d="M31 20 Q36 16 40 20 T49 20 M31 28 Q36 24 40 28 T49 28" fill="none" stroke="#DC2626" strokeWidth="2" />
          </>
        ) : type === 'THERMISTOR' ? (
          <circle cx="40" cy="24" r="11" fill={bodyFill} stroke="#BAE6FD" strokeWidth="1.4" />
        ) : type === 'FUSE_GLASS' ? (
          <>
            <rect x="20" y="16" width="40" height="16" rx="4" fill="#E0F2FE" fillOpacity="0.28" stroke="#94A3B8" strokeWidth="1.4" />
            <rect x="19" y="16" width="7" height="16" rx="1" fill="#CBD5E1" />
            <rect x="54" y="16" width="7" height="16" rx="1" fill="#CBD5E1" />
            <line x1="26" y1="24" x2="54" y2="24" stroke="#F59E0B" strokeWidth="1.6" />
          </>
        ) : (
          <>
            <rect x="20" y="16" width="40" height="16" rx="5" fill={bodyFill} stroke="#B48A5A" strokeWidth="1.2" />
            <rect x="26" y="16" width="4" height="16" fill="#DC2626" />
            <rect x="34" y="16" width="4" height="16" fill="#DC2626" />
            <rect x="42" y="16" width="4" height="16" fill="#92400E" />
            <rect x="51" y="16" width="3.5" height="16" fill="#F59E0B" />
          </>
        )}
      </svg>
    );
  }

  if (type === 'RESISTOR_SMD_0805' || type === 'CAP_SMD_0805' || type === 'LED_SMD_0603') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="18" y="15" width="44" height="18" rx="3" fill="#CBD5E1" />
        <rect x="25" y="15" width="30" height="18" fill={type === 'CAP_SMD_0805' ? '#C2855A' : '#1E293B'} />
        {type === 'LED_SMD_0603' ? (
          <circle cx="40" cy="24" r="5.5" fill="#FBBF24" />
        ) : type === 'RESISTOR_SMD_0805' ? (
          <text x="40" y="27" textAnchor="middle" fill="#F8FAFC" fontSize="9" fontFamily="monospace">
            221
          </text>
        ) : null}
      </svg>
    );
  }

  // 2. LEDs, RGB & Bargraph & Diodes
  if (type === 'LED' || type === 'LED_RGB') {
    const color = type === 'LED_RGB' ? '#A855F7' : '#EF4444';
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <line x1="33" y1="30" x2="33" y2="45" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="47" y1="30" x2="47" y2="43" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M28 29 V17 A12 12 0 0 1 52 17 V29 Z" fill={color} fillOpacity="0.88" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.2" />
        <rect x="25" y="28" width="30" height="4" rx="1.5" fill={color} />
        <circle cx="36" cy="14" r="3" fill="#FFFFFF" fillOpacity="0.45" />
      </svg>
    );
  }

  if (type === 'BARGRAPH_10SEG') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="10" y="13" width="60" height="22" rx="3" fill="#1E293B" stroke="#475569" strokeWidth="1.3" />
        {Array.from({ length: 10 }).map((_, i) => (
          <rect
            key={i}
            x={14 + i * 5.4}
            y="17"
            width="3.6"
            height="14"
            rx="0.6"
            fill={i < 6 ? '#22C55E' : i < 8 ? '#FACC15' : '#EF4444'}
          />
        ))}
      </svg>
    );
  }

  if (type === 'DIODE_RECTIFIER' || type === 'DIODE_ZENER' || type === 'DIODE_SCHOTTKY' || type === 'BRIDGE_RECTIFIER') {
    if (type === 'BRIDGE_RECTIFIER') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <rect x="22" y="10" width="36" height="22" rx="3" fill="#1E293B" stroke="#475569" strokeWidth="1.5" />
          <text x="40" y="24" textAnchor="middle" fill="#CBD5E1" fontSize="8" fontFamily="monospace">DB107</text>
          {[27, 36, 44, 53].map((x) => (
            <line key={x} x1={x} y1="32" x2={x} y2="42" stroke="#94A3B8" strokeWidth="2.2" />
          ))}
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <line x1="8" y1="24" x2="72" y2="24" stroke="#94A3B8" strokeWidth="2.8" strokeLinecap="round" />
        <rect x="24" y="15" width="32" height="18" rx="3" fill={type === 'DIODE_ZENER' ? '#EA580C' : '#1E293B'} stroke="#475569" />
        <rect x="46" y="15" width="5" height="18" fill="#E2E8F0" />
      </svg>
    );
  }

  // 3. Capacitors, Inductors & Crystal
  if (type === 'CAP_CERAMIC' || type === 'CAP_ELECTROLYTIC' || type === 'CAP_VARIABLE' || type === 'INDUCTOR' || type === 'CRYSTAL_16MHZ') {
    if (type === 'CAP_ELECTROLYTIC') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <line x1="34" y1="34" x2="34" y2="45" stroke="#94A3B8" strokeWidth="2.5" />
          <line x1="46" y1="34" x2="46" y2="43" stroke="#94A3B8" strokeWidth="2.5" />
          <rect x="27" y="9" width="26" height="26" rx="4" fill="#1D4ED8" stroke="#60A5FA" strokeWidth="1.2" />
          <rect x="44" y="9" width="5" height="26" fill="#E2E8F0" fillOpacity="0.85" />
          <ellipse cx="40" cy="9" rx="13" ry="3.5" fill="#CBD5E1" />
        </svg>
      );
    }
    if (type === 'INDUCTOR') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <line x1="8" y1="26" x2="72" y2="26" stroke="#94A3B8" strokeWidth="2.5" />
          {[24, 32, 40, 48, 56].map((cx) => (
            <ellipse key={cx} cx={cx} cy="24" rx="4" ry="10" fill="none" stroke="#D97706" strokeWidth="2.8" />
          ))}
        </svg>
      );
    }
    if (type === 'CRYSTAL_16MHZ') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <line x1="33" y1="30" x2="33" y2="44" stroke="#94A3B8" strokeWidth="2.4" />
          <line x1="47" y1="30" x2="47" y2="44" stroke="#94A3B8" strokeWidth="2.4" />
          <rect x="24" y="11" width="32" height="20" rx="8" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.3" />
          <text x="40" y="23.5" textAnchor="middle" fill="#0F172A" fontSize="7.5" fontFamily="monospace" fontWeight="bold">16M</text>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <line x1="33" y1="30" x2="33" y2="44" stroke="#94A3B8" strokeWidth="2.4" />
        <line x1="47" y1="30" x2="47" y2="44" stroke="#94A3B8" strokeWidth="2.4" />
        <ellipse cx="40" cy="20" rx="14" ry="12" fill={type === 'CAP_VARIABLE' ? '#38BDF8' : '#EA580C'} stroke="#FDBA74" strokeWidth="1.2" />
      </svg>
    );
  }

  // 4. Power Supplies & Battery Monitors
  if (type === 'BATTERY_9V' || type === 'HOLDER_18650_2X' || type === 'DC_POWER_SUPPLY' || type === 'BATTERY_INDICATOR') {
    if (type === 'BATTERY_9V' || type === 'HOLDER_18650_2X') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <rect x="21" y="10" width="38" height="32" rx="4" fill="#1E293B" stroke="#475569" strokeWidth="1.4" />
          <rect x="21" y="10" width="38" height="11" rx="3" fill={type === 'HOLDER_18650_2X' ? '#0284C7' : '#D97706'} />
          <rect x="29" y="5" width="7" height="5" rx="1" fill="#CBD5E1" />
          <rect x="44" y="5" width="7" height="5" rx="1" fill="#CBD5E1" />
          <text x="40" y="34" textAnchor="middle" fill="#F8FAFC" fontSize="8.5" fontWeight="bold">
            {type === 'HOLDER_18650_2X' ? '7.4V' : '9V'}
          </text>
        </svg>
      );
    }
    if (type === 'BATTERY_INDICATOR') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <rect x="14" y="8" width="52" height="28" rx="4" fill="#0F172A" stroke="#06B6D4" strokeWidth="1.5" />
          <rect x="20" y="14" width="28" height="12" rx="2" fill="#022C22" />
          <text x="34" y="23" textAnchor="middle" fill="#34D399" fontSize="8" fontFamily="monospace">4.8V</text>
          <circle cx="57" cy="20" r="4" fill="#EF4444" />
          <line x1="28" y1="36" x2="28" y2="43" stroke="#EF4444" strokeWidth="2.5" />
          <line x1="52" y1="36" x2="52" y2="43" stroke="#94A3B8" strokeWidth="2.5" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="14" y="9" width="52" height="28" rx="4" fill="#0F172A" stroke="#F59E0B" strokeWidth="1.5" />
        <text x="40" y="26" textAnchor="middle" fill="#FCD34D" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
          5.0V DC
        </text>
      </svg>
    );
  }

  // 5. Switches & Potentiometer
  if (category === 'switch' || type === 'POTENTIOMETER') {
    if (type === 'POTENTIOMETER') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <circle cx="40" cy="21" r="14" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
          <circle cx="40" cy="21" r="8" fill="#E2E8F0" />
          <line x1="40" y1="21" x2="46" y2="15" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
          {[31, 40, 49].map((x) => (
            <line key={x} x1={x} y1="35" x2={x} y2="44" stroke="#94A3B8" strokeWidth="2.3" />
          ))}
        </svg>
      );
    }
    if (type === 'DIP_SWITCH_4' || type === 'DIP_SWITCH_8') {
      return (
        <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
          <rect x="16" y="11" width="48" height="24" rx="2.5" fill="#DC2626" stroke="#FCA5A5" strokeWidth="1.2" />
          {[24, 34, 44, 54].map((x, idx) => (
            <g key={x}>
              <rect x={x - 2.5} y="15" width="5" height="16" rx="1" fill="#0F172A" />
              <rect x={x - 2} y={idx % 2 === 0 ? 16 : 23} width="4" height="7" rx="0.8" fill="#F8FAFC" />
            </g>
          ))}
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="22" y="10" width="36" height="26" rx="4" fill="#334155" stroke="#94A3B8" strokeWidth="1.3" />
        <circle cx="40" cy="23" r="8.5" fill={type === 'SLIDE_SWITCH' ? '#0F172A' : '#1E293B'} stroke="#CBD5E1" strokeWidth="1.4" />
        {type === 'SLIDE_SWITCH' ? (
          <rect x="33" y="19" width="8" height="8" rx="1.5" fill="#CBD5E1" />
        ) : (
          <circle cx="40" cy="23" r="5" fill="#EF4444" />
        )}
      </svg>
    );
  }

  // 6. Microcontrollers & Shields
  if (category === 'mcu' || category === 'shield') {
    const pcbColor = type === 'ESP32' || type === 'ESP8266' ? '#1E293B' : type === 'RPI_PICO' || type === 'RPI_GPIO' ? '#15803D' : '#0284C7';
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="11" y="7" width="58" height="34" rx="4" fill={pcbColor} stroke="#7DD3FC" strokeOpacity="0.6" strokeWidth="1.3" />
        <rect x="8" y="16" width="9" height="12" rx="1.5" fill="#CBD5E1" />
        <rect x="31" y="17" width="18" height="14" rx="1.5" fill="#0F172A" stroke="#475569" />
        <rect x="20" y="9" width="38" height="3.5" fill="#0F172A" />
        <rect x="20" y="35.5" width="38" height="3.5" fill="#0F172A" />
        <circle cx="57" cy="24" r="2.2" fill="#22C55E" />
      </svg>
    );
  }

  // 7. Displays & Outputs
  if (type === 'LCD_16X2' || type === 'LCD_20X4_I2C' || type === 'OLED_DISPLAY') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="10" y="8" width="60" height="32" rx="3" fill="#15803D" stroke="#4ADE80" strokeOpacity="0.5" />
        <rect x="15" y="13" width="50" height="20" rx="1.5" fill={type === 'OLED_DISPLAY' ? '#090D16' : '#0284C7'} />
        <text x="40" y="26" textAnchor="middle" fill="#E0F2FE" fontSize="7.5" fontFamily="monospace">
          {type === 'OLED_DISPLAY' ? '128x64' : type === 'LCD_20X4_I2C' ? '20x4 I2C' : '16x2 LCD'}
        </text>
      </svg>
    );
  }

  if (type === 'SEVEN_SEG') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="24" y="6" width="32" height="36" rx="3" fill="#0F172A" stroke="#475569" strokeWidth="1.3" />
        <text x="40" y="32" textAnchor="middle" fill="#EF4444" fontSize="24" fontFamily="monospace" fontWeight="bold">8</text>
      </svg>
    );
  }

  if (type === 'NEOPIXEL_STRIP' || type === 'MAX7219_MATRIX') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="12" y="11" width="56" height="26" rx="4" fill="#1E293B" stroke="#475569" strokeWidth="1.2" />
        {['#EF4444', '#F59E0B', '#22C55E', '#06B6D4', '#3B82F6', '#A855F7'].map((col, idx) => (
          <circle key={col} cx={19 + idx * 8.4} cy="24" r="3" fill={col} />
        ))}
      </svg>
    );
  }

  if (type === 'PIEZO_BUZZER' || type === 'SPEAKER_3W') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <circle cx="40" cy="24" r="15" fill="#0F172A" stroke="#475569" strokeWidth="2" />
        <circle cx="40" cy="24" r="9" fill="#1E293B" />
        <circle cx="40" cy="24" r="3" fill="#CBD5E1" />
      </svg>
    );
  }

  if (
    type === 'SERVO_MOTOR' ||
    type === 'MG996R_SERVO' ||
    type === 'DC_MOTOR' ||
    type === 'TT_GEAR_MOTOR' ||
    type === 'STEPPER_28BYJ48' ||
    type === 'STEPPER_NEMA17'
  ) {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect
          x="18"
          y="12"
          width="38"
          height="24"
          rx="3"
          fill={type === 'SERVO_MOTOR' || type === 'MG996R_SERVO' ? '#2563EB' : '#64748B'}
          stroke="#94A3B8"
          strokeWidth="1.2"
        />
        <circle cx="48" cy="24" r="7" fill="#E2E8F0" />
        <rect x="46" y="12" width="4" height="16" rx="2" fill="#F8FAFC" />
      </svg>
    );
  }

  // 8. Sensors
  if (type === 'SENSOR_HCSR04') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="12" y="10" width="56" height="26" rx="3" fill="#0284C7" stroke="#7DD3FC" strokeWidth="1.2" />
        <circle cx="27" cy="23" r="9" fill="#CBD5E1" stroke="#475569" strokeWidth="1.4" />
        <circle cx="27" cy="23" r="5" fill="#1E293B" />
        <circle cx="53" cy="23" r="9" fill="#CBD5E1" stroke="#475569" strokeWidth="1.4" />
        <circle cx="53" cy="23" r="5" fill="#1E293B" />
      </svg>
    );
  }

  if (category === 'sensor' || category === 'kit_weather') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="18" y="9" width="44" height="26" rx="4" fill="#0F766E" stroke="#5EEAD4" strokeWidth="1.2" />
        <circle cx="40" cy="22" r="7" fill="#14B8A6" fillOpacity="0.45" stroke="#99F6E4" />
        {[28, 36, 44, 52].map((x) => (
          <line key={x} x1={x} y1="35" x2={x} y2="43" stroke="#FBBF24" strokeWidth="2.2" />
        ))}
      </svg>
    );
  }

  // 9. Instruments & Probes
  if (category === 'instrument' || type === 'FREQ_COUNTER') {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="15" y="8" width="50" height="30" rx="4" fill="#0F172A" stroke="#06B6D4" strokeWidth="1.5" />
        <polyline points="21,25 27,25 27,16 35,16 35,28 43,28 43,16 51,16 51,25 59,25" fill="none" stroke="#22D3EE" strokeWidth="2" />
        <text x="40" y="35" textAnchor="middle" fill="#94A3B8" fontSize="6.5" fontFamily="monospace">{shortName.slice(0, 10)}</text>
      </svg>
    );
  }

  // 10. Transistors & Regulators (TO-92 / TO-220)
  if (
    type === 'TRANSISTOR_NPN' ||
    type === 'TRANSISTOR_PNP' ||
    type === 'TRANSISTOR_SOT23' ||
    type === 'MOSFET_N' ||
    type === 'SCR_TRIAC' ||
    type === 'REGULATOR_7805' ||
    type === 'REGULATOR_7812' ||
    type === 'REGULATOR_7809' ||
    type === 'REGULATOR_7905' ||
    type === 'REGULATOR_LM317'
  ) {
    return (
      <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
        <rect x="27" y="12" width="26" height="20" rx="3" fill="#1E293B" stroke="#64748B" strokeWidth="1.3" />
        <rect x="29" y="7" width="22" height="5" rx="1" fill="#CBD5E1" />
        <circle cx="40" cy="9.5" r="1.5" fill="#0F172A" />
        {[32, 40, 48].map((x) => (
          <line key={x} x1={x} y1="32" x2={x} y2="43" stroke="#94A3B8" strokeWidth="2.3" />
        ))}
      </svg>
    );
  }

  // 11. DIP ICs & General Modules
  const pinsPerSide = Math.max(4, Math.min(8, Math.round(pinCount / 2)));
  const chipW = pinsPerSide * 7 + 8;
  const chipX = 40 - chipW / 2;
  return (
    <svg viewBox="0 0 80 48" className="w-16 h-10" aria-hidden="true">
      {Array.from({ length: pinsPerSide }).map((_, idx) => {
        const px = chipX + 5 + idx * 7;
        return (
          <g key={idx}>
            <rect x={px - 1.3} y="8" width="2.6" height="6" fill="#CBD5E1" />
            <rect x={px - 1.3} y="34" width="2.6" height="6" fill="#CBD5E1" />
          </g>
        );
      })}
      <rect x={chipX} y="13" width={chipW} height="22" rx="2.5" fill="#1E293B" stroke="#475569" strokeWidth="1.3" />
      <path d={`M${chipX} 21 A3 3 0 0 1 ${chipX} 27`} fill="#0F172A" />
      <text x="40" y="26.5" textAnchor="middle" fill="#E2E8F0" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
        {isDipIc ? shortName.slice(0, 7) : shortName.slice(0, 8)}
      </text>
    </svg>
  );
};
