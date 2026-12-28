"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { useChapter } from "@/components/ChapterProvider";
import { localMapAttribution } from "@/lib/map-config";
import { themeConfig, type ThemeConfig, type ThemeName } from "@/lib/theme";
import { useLabels } from "@/components/useLabels";

// Fix default marker icons
const DefaultIcon = L.icon({
  iconUrl: "/leaflet/marker-icon.png",
  iconRetinaUrl: "/leaflet/marker-icon-2x.png",
  shadowUrl: "/leaflet/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

// Marker in the theme colors, if the theme sets any
function themedIcon(colors: NonNullable<ThemeConfig["mapMarker"]>) {
  return L.divIcon({
    className: "",
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 28 40" aria-hidden="true">
      <path d="M14 1C6.8 1 1 6.8 1 14c0 9.6 13 25 13 25s13-15.4 13-25C27 6.8 21.2 1 14 1z" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2"/>
      <circle cx="14" cy="14" r="5" fill="${colors.dot}"/>
    </svg>`,
    iconSize: [28, 40],
    iconAnchor: [14, 40],
    popupAnchor: [0, -36],
  });
}

function markerIcon(theme: ThemeName) {
  const { mapMarker } = themeConfig(theme);
  return mapMarker ? themedIcon(mapMarker) : DefaultIcon;
}

interface ActionMapProps {
  actions: {
    id: string;
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
    district: { number: number; name: string } | null;
    category: string;
    contactName: string;
    _count: { signups: number };
    maxParticipants: number | null;
  }[];
  onSelect: (id: string) => void;
}

function FitBounds({ actions }: { actions: ActionMapProps["actions"] }) {
  const map = useMap();

  useEffect(() => {
    const validActions = actions.filter((a) => a.latitude && a.longitude);
    if (validActions.length > 0) {
      const bounds = L.latLngBounds(
        validActions.map((a) => [a.latitude!, a.longitude!] as [number, number])
      );
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }
  }, [actions, map]);

  return null;
}

// Touch devices: one finger scrolls the page, two fingers move and zoom the map.
// With dragging disabled, Leaflet's pinch handler still pans along with the fingers.
const isTouchDevice = () =>
  typeof window !== "undefined" && window.matchMedia("(hover: none) and (pointer: coarse)").matches;

export default function ActionMap({ actions, onSelect }: ActionMapProps) {
  const t = useTranslations("public");
  const common = useTranslations("common");
  const locale = useLocale();
  const { districtWords } = useLabels();
  const chapter = useChapter();
  const icon = useMemo(() => markerIcon(chapter.theme), [chapter.theme]);
  // Memoized so that re-renders (e.g. the touch hint) don't re-run FitBounds and reset the view
  const geoActions = useMemo(
    () => actions.filter((a) => a.latitude && a.longitude),
    [actions]
  );
  const [touch] = useState(isTouchDevice);
  const [showHint, setShowHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (hintTimer.current) clearTimeout(hintTimer.current);
  }, []);

  function handleTouchMove(e: React.TouchEvent) {
    if (!touch) return;
    if (hintTimer.current) clearTimeout(hintTimer.current);
    if (e.touches.length === 1) {
      setShowHint(true);
      hintTimer.current = setTimeout(() => setShowHint(false), 1500);
    } else {
      setShowHint(false);
    }
  }

  return (
    <div
      className="relative h-[500px] md:h-[600px] rounded-xl overflow-hidden border border-gray-200"
      onTouchMove={handleTouchMove}
      onTouchEnd={(e) => {
        if (e.touches.length === 0 && hintTimer.current) {
          clearTimeout(hintTimer.current);
          hintTimer.current = setTimeout(() => setShowHint(false), 800);
        }
      }}
    >
      {touch && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center bg-ink/60 p-6 text-center text-lg font-bold text-canvas transition-opacity duration-300 ${
            showHint ? "opacity-100" : "opacity-0"
          }`}
        >
          {t("map.twoFingers")}
        </div>
      )}
      <MapContainer
        center={[chapter.mapLatitude, chapter.mapLongitude]}
        zoom={chapter.mapZoom}
        dragging={!touch}
        className="h-full w-full"
      >
        <TileLayer attribution={localMapAttribution(chapter.mapAttribution, locale)} url={chapter.mapTileUrl} />

        <FitBounds actions={geoActions} />

        {geoActions.map((action) => (
          <Marker
            key={action.id}
            icon={icon}
            position={[action.latitude!, action.longitude!]}
          >
            <Popup>
              <div className="min-w-[200px]">
                <h3 className="font-bold text-primary mb-1">{action.title}</h3>
                <p className="text-sm text-gray-600">
                  📅 {format(new Date(action.date), "d. MMMM yyyy", { locale: de })}
                </p>
                <p className="text-sm text-gray-600">
                  🕐 {common("timeRange", { start: action.startTime, end: action.endTime })}
                </p>
                <p className="text-sm text-gray-600">📍 {action.address}</p>
                <p className="text-sm text-gray-600">
                  {action.district
                    ? `${districtWords.short} ${chapter.showDistrictNumbers ? action.district.number : action.district.name}`
                    : districtWords.all}{" "}
                  · 👤 {action.contactName}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {t("card.signups", { count: action._count.signups })}
                  {action.maxParticipants ? ` / ${action.maxParticipants}` : ""}
                </p>
                <button
                  onClick={() => onSelect(action.id)}
                  className="mt-2 text-sm bg-primary text-white px-3 py-1 rounded-button font-bold hover:bg-primary-hover"
                >
                  {t("map.signUp")}
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
