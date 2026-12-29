import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Bird,
  Compass,
  Crosshair,
  Edit3,
  ExternalLink,
  Eye,
  GitFork,
  Image as ImageIcon,
  Info,
  Layers,
  List,
  Loader2,
  MapPin,
  Navigation,
  NotebookPen,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  HABITAT_META,
  HK_CENTER_COORDS,
  MAP_TILE_LAYERS,
  MONTH_LABELS,
  REGION_META,
  type MapLayerId,
} from '../../data/constants';
import { filterEcoSpots } from '../../data/searchAndFilter';
import { createCustomSpotPayload } from '../../services/customSpotsStorage';
import {
  exploreINatAreaObservations,
  fetchSpeciesHKMapPoints,
  fetchSpotNearbyObservations,
  type INatAreaExploreResult,
} from '../../services/inaturalist';
import {
  buildOfficialRecordForEBirdSighting,
  findEBirdSightingsForSpecies,
  findEBirdTaxonForSpecies,
  loadAllOfficialBiodiversity,
  loadEBirdHKBundle,
  loadSssiBundle,
  loadSssiMapsBundle,
  normalizeBinomialKey,
} from '../../services/officialChecklist';
import {
  buildINatSupplementarySpecies,
  buildTreeOfLife,
  searchTreeNodes,
  TREE_RANK_META,
  type TreeOfLifeIndex,
} from '../../services/treeOfLifeBuilder';
import type {
  BioKingdom,
  EBirdHKBundle,
  EBirdHotspotRecord,
  EBirdSightingRecord,
  EcoSpot,
  GenusHKPhotoSpecies,
  HKRegion,
  HabitatType,
  INatObservationRecord,
  OfficialChecklistSpecies,
  Species,
  SpeciesMapFocusRequest,
  SssiBoundaryMapImage,
  SssiSiteRecord,
  SssiVaultBundle,
  TreeTaxonRank,
} from '../../types/biodiversity';
import {
  formatCoordinates,
  formatDistanceKm,
  haversineDistanceKm,
} from '../../utils/geo';
import {
  CitationList,
  HabitatBadge,
  IucnBadge,
  TaxonBadge,
} from '../common/Badges';

interface MapExplorerViewProps {
  isUnlocked: boolean;
  spots: EcoSpot[];
  speciesList: Species[];
  selectedSpotId: string | null;
  onSelectSpot: (spotId: string | null) => void;
  onSelectSpecies: (speciesId: string) => void;
  onSelectOfficialSpecies?: (item: OfficialChecklistSpecies) => void;
  onQuickLogSpot: (spot: EcoSpot) => void;
  onQuickNoteSpot: (spot: EcoSpot) => void;
  onSaveCustomSpot: (spot: EcoSpot) => void;
  onDeleteCustomSpot: (spotId: string) => void;
  speciesMapFocus?: SpeciesMapFocusRequest | null;
  onClearSpeciesMapFocus?: () => void;
}

export function MapExplorerView({
  isUnlocked,
  spots,
  speciesList,
  selectedSpotId,
  onSelectSpot,
  onSelectSpecies,
  onSelectOfficialSpecies,
  onQuickLogSpot,
  onQuickNoteSpot,
  onSaveCustomSpot,
  onDeleteCustomSpot,
  speciesMapFocus = null,
  onClearSpeciesMapFocus,
}: MapExplorerViewProps) {
  const [regionFilter, setRegionFilter] = useState<HKRegion | 'all'>('all');
  const [habitatFilter, setHabitatFilter] = useState<HabitatType | 'all'>('all');
  const [onlyReelsSpots, setOnlyReelsSpots] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [layerId, setLayerId] = useState<MapLayerId>('topo');
  const [isListOpen, setIsListOpen] = useState(false);
  const [isLayerMenuOpen, setIsLayerMenuOpen] = useState(false);
  const [isLegendOpen, setIsLegendOpen] = useState(false);

  // Add / Edit Custom Eco-Spot state
  const [isAddSpotOpen, setIsAddSpotOpen] = useState(false);
  const [isPickingCoords, setIsPickingCoords] = useState(false);
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [spotZhName, setSpotZhName] = useState('');
  const [spotEnName, setSpotEnName] = useState('');
  const [spotRegion, setSpotRegion] = useState<HKRegion>('NT');
  const [spotDistrict, setSpotDistrict] = useState('');
  const [spotHabitat, setSpotHabitat] = useState<HabitatType>('forest');
  const [spotBestMonths, setSpotBestMonths] = useState<number[]>([
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
  ]);
  const [spotLat, setSpotLat] = useState(String(HK_CENTER_COORDS[0]));
  const [spotLng, setSpotLng] = useState(String(HK_CENTER_COORDS[1]));
  const [spotAccess, setSpotAccess] = useState('');
  const [spotNotes, setSpotNotes] = useState('');
  const [spotFormError, setSpotFormError] = useState<string | null>(null);

  const [userCoords, setUserCoords] = useState<[number, number] | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  // Live iNaturalist nearby observation overlay state
  const [showLiveOverlay, setShowLiveOverlay] = useState(false);
  const [liveObservations, setLiveObservations] = useState<
    INatObservationRecord[]
  >([]);
  const [loadingOverlay, setLoadingOverlay] = useState(false);
  const [overlayError, setOverlayError] = useState<string | null>(null);

  // eBird Hong Kong Hotspots Reference Layer (Unlocked Mode only)
  const [showEBirdHotspots, setShowEBirdHotspots] = useState(false);
  const [ebirdBundle, setEBirdBundle] = useState<EBirdHKBundle | null>(null);
  const [selectedEBirdHotspot, setSelectedEBirdHotspot] =
    useState<EBirdHotspotRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<'eco' | 'sssi' | 'ebird' | 'inat'>(
    'eco'
  );
  const [ebirdSearchQuery, setEBirdSearchQuery] = useState('');
  const [ebirdSort, setEBirdSort] = useState<'species' | 'distance'>('species');
  const [showAllEBirdList, setShowAllEBirdList] = useState(false);

  // Hong Kong Sites of Special Scientific Interest (SSSI, 67 active sites — Unlocked Mode only)
  const [showSssiLayer, setShowSssiLayer] = useState(false);
  const [sssiBundle, setSssiBundle] = useState<SssiVaultBundle | null>(null);
  const [selectedSssi, setSelectedSssi] = useState<SssiSiteRecord | null>(null);
  const [sssiSearchQuery, setSssiSearchQuery] = useState('');
  const [sssiRegionFilter, setSssiRegionFilter] = useState<HKRegion | 'all'>(
    'all'
  );
  const [sssiMapsByCode, setSssiMapsByCode] = useState<Record<
    string,
    SssiBoundaryMapImage
  > | null>(null);
  const [loadingSssiMap, setLoadingSssiMap] = useState(false);
  const [sssiMapError, setSssiMapError] = useState<string | null>(null);
  const [showInlineSssiMap, setShowInlineSssiMap] = useState(false);
  const [zoomedSssiMap, setZoomedSssiMap] = useState<{
    title: string;
    image: SssiBoundaryMapImage;
  } | null>(null);

  // iNaturalist Map Area Explorer (Month + Place/Viewport/GPS + Tree of Life Taxon Filter)
  const [explorePlaceMode, setExplorePlaceMode] = useState<string>('viewport');
  const [exploreRadiusKm, setExploreRadiusKm] = useState<number>(3);
  const [exploreMonth, setExploreMonth] = useState<number | 'all'>('all');
  const [exploreTaxon, setExploreTaxon] = useState<{
    scientificName: string;
    zhName: string;
    rank: TreeTaxonRank | 'species';
    kingdom?: BioKingdom;
    nodeKey?: string;
  } | null>(null);
  const [exploreTaxonQuery, setExploreTaxonQuery] = useState('');
  const [exploreTreeIndex, setExploreTreeIndex] =
    useState<TreeOfLifeIndex | null>(null);
  const [exploreAllSpecies, setExploreAllSpecies] = useState<
    OfficialChecklistSpecies[]
  >([]);
  const [exploreResult, setExploreResult] =
    useState<INatAreaExploreResult | null>(null);
  const [exploreSummaryLabel, setExploreSummaryLabel] = useState('');
  const [loadingExplore, setLoadingExplore] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);
  const exploreRequestSeqRef = useRef(0);

  // 1-Click Species Hong Kong Recorded Locations Overlay (Unlocked Mode only)
  const [distMonth, setDistMonth] = useState<number | 'all'>('all');
  const [speciesMapPoints, setSpeciesMapPoints] = useState<
    INatObservationRecord[]
  >([]);
  const [speciesMapTotal, setSpeciesMapTotal] = useState<number | null>(null);
  const [speciesEBirdPointsCount, setSpeciesEBirdPointsCount] = useState(0);
  const [loadingSpeciesPoints, setLoadingSpeciesPoints] = useState(false);
  const [speciesPointsError, setSpeciesPointsError] = useState<string | null>(
    null
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const spotMarkersRef = useRef<L.LayerGroup | null>(null);
  const liveLayerRef = useRef<L.LayerGroup | null>(null);
  const ebirdLayerRef = useRef<L.LayerGroup | null>(null);
  const sssiLayerRef = useRef<L.LayerGroup | null>(null);
  const speciesDistLayerRef = useRef<L.LayerGroup | null>(null);
  const areaExploreLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);

  const speciesById = useMemo(
    () => new Map(speciesList.map((s) => [s.id, s])),
    [speciesList]
  );

  const reelsSpotsCount = useMemo(
    () => spots.filter((s) => Boolean(s.reelsSurvey)).length,
    [spots]
  );

  const filteredSpots = useMemo(() => {
    const preFiltered =
      isUnlocked && onlyReelsSpots
        ? spots.filter((s) => Boolean(s.reelsSurvey))
        : spots;
    const base = filterEcoSpots(preFiltered, {
      query: searchQuery,
      region: regionFilter,
      habitat: habitatFilter,
    });
    if (!userCoords) return base;
    return [...base].sort(
      (a, b) =>
        haversineDistanceKm(userCoords, a.coordinates) -
        haversineDistanceKm(userCoords, b.coordinates)
    );
  }, [
    spots,
    isUnlocked,
    onlyReelsSpots,
    searchQuery,
    regionFilter,
    habitatFilter,
    userCoords,
  ]);

  const selectedSpot = useMemo(
    () => spots.find((s) => s.id === selectedSpotId) ?? null,
    [spots, selectedSpotId]
  );

  // Initialize Leaflet full-viewport map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: HK_CENTER_COORDS,
      zoom: 11,
      minZoom: 10,
      maxZoom: 18,
      zoomControl: false,
    });

    // Place zoom controls at bottom-right so top floating pills never collide on iPhone
    if (L.control?.zoom) {
      L.control.zoom({ position: 'bottomright' }).addTo(map);
    }

    spotMarkersRef.current = L.layerGroup().addTo(map);
    liveLayerRef.current = L.layerGroup().addTo(map);
    ebirdLayerRef.current = L.layerGroup().addTo(map);
    sssiLayerRef.current = L.layerGroup().addTo(map);
    speciesDistLayerRef.current = L.layerGroup().addTo(map);
    areaExploreLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch tile layers cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = MAP_TILE_LAYERS[layerId];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      attribution: cfg.attribution,
    }).addTo(map);
  }, [layerId]);

  // Turn off live iNat overlay, SSSI layer & eBird hotspots if user locks back to Simple Mode
  useEffect(() => {
    if (!isUnlocked) {
      if (showLiveOverlay) setShowLiveOverlay(false);
      if (showEBirdHotspots) setShowEBirdHotspots(false);
      if (showSssiLayer) setShowSssiLayer(false);
      if (onlyReelsSpots) setOnlyReelsSpots(false);
      setDrawerTab('eco');
      setEBirdSearchQuery('');
      setEBirdBundle(null);
      setSelectedEBirdHotspot(null);
      setSssiBundle(null);
      setSelectedSssi(null);
      setSssiMapsByCode(null);
      setShowInlineSssiMap(false);
      setZoomedSssiMap(null);
      setSssiSearchQuery('');
      setSssiRegionFilter('all');
      setExploreResult(null);
      setExploreError(null);
      setExploreTaxon(null);
      setExploreTaxonQuery('');
      ebirdLayerRef.current?.clearLayers();
      sssiLayerRef.current?.clearLayers();
      speciesDistLayerRef.current?.clearLayers();
      areaExploreLayerRef.current?.clearLayers();
      return;
    }
    let cancelled = false;
    loadEBirdHKBundle()
      .then((bundle) => {
        if (!cancelled) setEBirdBundle(bundle);
      })
      .catch(() => {
        if (!cancelled) setEBirdBundle(null);
      });
    loadSssiBundle()
      .then((bundle) => {
        if (!cancelled) setSssiBundle(bundle);
      })
      .catch(() => {
        if (!cancelled) setSssiBundle(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isUnlocked, showLiveOverlay, showEBirdHotspots, showSssiLayer]);

  // Render toggleable Hong Kong SSSI (67 active sites) layer + official hectare area halo
  useEffect(() => {
    const layer = sssiLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!isUnlocked || !sssiBundle) return;
    if (!showSssiLayer && !selectedSssi) return;

    const sitesToRender = showSssiLayer
      ? sssiBundle.sites
      : selectedSssi
        ? [selectedSssi]
        : [];

    sitesToRender.forEach((site) => {
      const isSel = selectedSssi?.code === site.code;
      if (isSel && site.areaHa && site.areaHa > 0 && typeof L.circle === 'function') {
        const radiusMeters = Math.max(
          110,
          Math.min(2800, Math.sqrt((site.areaHa * 10000) / Math.PI))
        );
        L.circle(site.coordinates, {
          radius: radiusMeters,
          color: '#7c3aed',
          weight: 2,
          dashArray: '5 4',
          fillColor: '#a78bfa',
          fillOpacity: 0.22,
        }).addTo(layer);
      }

      const marker = L.circleMarker(site.coordinates, {
        radius: isSel ? 9 : 6,
        color: isSel ? '#ffffff' : '#5b21b6',
        weight: isSel ? 2.5 : 1.8,
        fillColor: isSel ? '#7c3aed' : '#8b5cf6',
        fillOpacity: isSel ? 0.96 : 0.82,
      })
        .bindTooltip(
          `<strong>SSSI #${site.code} · ${site.zhName}</strong><br/><span style="opacity:0.85">${site.enName}${site.areaHa ? ` · ${site.areaHa} 公頃` : ''}</span>`,
          { direction: 'top', offset: [0, -8] }
        )
        .on('click', () => {
          setIsLayerMenuOpen(false);
          onSelectSpot(null);
          setSelectedEBirdHotspot(null);
          setShowInlineSssiMap(false);
          setSssiMapError(null);
          setSelectedSssi(site);
        });
      marker.addTo(layer);
    });
  }, [isUnlocked, showSssiLayer, sssiBundle, selectedSssi, onSelectSpot]);

  const filteredSssiSites = useMemo<SssiSiteRecord[]>(() => {
    if (!sssiBundle) return [];
    const q = sssiSearchQuery.trim().toLowerCase();
    const base = sssiBundle.sites.filter((s) => {
      if (sssiRegionFilter !== 'all' && s.region !== sssiRegionFilter) {
        return false;
      }
      if (!q) return true;
      const hay = [
        s.code,
        s.zhName,
        s.enName,
        s.districtZh,
        s.summaryEn,
        ...s.mentionedSpecies.map((m) => `${m.s} ${m.z}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    if (userCoords) {
      return [...base].sort(
        (a, b) =>
          haversineDistanceKm(userCoords, a.coordinates) -
          haversineDistanceKm(userCoords, b.coordinates)
      );
    }
    return base;
  }, [sssiBundle, sssiSearchQuery, sssiRegionFilter, userCoords]);

  async function handleToggleSssiBoundaryMap() {
    if (!selectedSssi) return;
    if (showInlineSssiMap) {
      setShowInlineSssiMap(false);
      return;
    }
    if (sssiMapsByCode) {
      setShowInlineSssiMap(true);
      return;
    }
    setLoadingSssiMap(true);
    setSssiMapError(null);
    try {
      const mapsBundle = await loadSssiMapsBundle();
      setSssiMapsByCode(mapsBundle.byCode);
      setShowInlineSssiMap(true);
    } catch (err) {
      setSssiMapError(
        err instanceof Error ? err.message : '未能載入規劃署官方邊界圖'
      );
    } finally {
      setLoadingSssiMap(false);
    }
  }

  async function handleOpenSssiMentionedSpecies(sciName: string) {
    if (!onSelectOfficialSpecies) return;
    try {
      const all = await loadAllOfficialBiodiversity();
      const exact = sciName.trim().toLowerCase();
      const bin = normalizeBinomialKey(sciName);
      const hit = all.find(
        (m) =>
          m.scientificName.toLowerCase() === exact ||
          normalizeBinomialKey(m.scientificName) === bin
      );
      if (hit) onSelectOfficialSpecies(hit);
    } catch {
      // ignore
    }
  }

  // Render toggleable eBird Hong Kong Birding Hotspots layer
  useEffect(() => {
    const layer = ebirdLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!isUnlocked || !showEBirdHotspots || !ebirdBundle) {
      setSelectedEBirdHotspot(null);
      return;
    }

    ebirdBundle.hotspots.forEach((h) => {
      const isSelected = selectedEBirdHotspot?.locId === h.locId;
      const radius = isSelected
        ? 8.5
        : h.numSpeciesAllTime >= 200
          ? 6.5
          : h.numSpeciesAllTime >= 100
            ? 5
            : 4;
      const marker = L.circleMarker([h.lat, h.lng], {
        radius,
        color: isSelected ? '#ffffff' : '#0369a1',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: isSelected ? '#0284c7' : '#38bdf8',
        fillOpacity: isSelected ? 0.95 : 0.72,
      })
        .bindTooltip(
          `<strong>${h.locName}</strong><br/><span style="opacity:0.85">eBird 歷來 ${h.numSpeciesAllTime} 種鳥類</span>`,
          { direction: 'top', offset: [0, -8] }
        )
        .on('click', () => {
          setIsLayerMenuOpen(false);
          onSelectSpot(null);
          setSelectedEBirdHotspot(h);
        });
      marker.addTo(layer);
    });
  }, [isUnlocked, showEBirdHotspots, ebirdBundle, selectedEBirdHotspot, onSelectSpot]);

  const ebirdHotspotActivityMap = useMemo(() => {
    const map = new Map<string, { recentCount: number; notableCount: number }>();
    if (!ebirdBundle) return map;
    for (const s of ebirdBundle.recentSightings) {
      if (!s.locId) continue;
      const cur = map.get(s.locId) ?? { recentCount: 0, notableCount: 0 };
      cur.recentCount++;
      map.set(s.locId, cur);
    }
    for (const s of ebirdBundle.notableSightings) {
      if (!s.locId) continue;
      const cur = map.get(s.locId) ?? { recentCount: 0, notableCount: 0 };
      cur.notableCount++;
      map.set(s.locId, cur);
    }
    return map;
  }, [ebirdBundle]);

  const filteredEBirdHotspots = useMemo<EBirdHotspotRecord[]>(() => {
    if (!ebirdBundle) return [];
    const q = ebirdSearchQuery.trim().toLowerCase();
    const base = q
      ? ebirdBundle.hotspots.filter((h) =>
          `${h.locName} ${h.locId}`.toLowerCase().includes(q)
        )
      : ebirdBundle.hotspots;
    if (ebirdSort === 'distance' && userCoords) {
      return [...base].sort(
        (a, b) =>
          haversineDistanceKm(userCoords, [a.lat, a.lng]) -
          haversineDistanceKm(userCoords, [b.lat, b.lng])
      );
    }
    return base;
  }, [ebirdBundle, ebirdSearchQuery, ebirdSort, userCoords]);

  const selectedEBirdHotspotSightings = useMemo<EBirdSightingRecord[]>(() => {
    if (!selectedEBirdHotspot || !ebirdBundle) return [];
    const seen = new Set<string>();
    const list: EBirdSightingRecord[] = [];
    for (const s of [
      ...ebirdBundle.notableSightings,
      ...ebirdBundle.recentSightings,
    ]) {
      if (s.locId !== selectedEBirdHotspot.locId) continue;
      if (seen.has(s.speciesCode)) continue;
      seen.add(s.speciesCode);
      list.push(s);
    }
    return list.sort((a, b) =>
      a.isNotable !== b.isNotable
        ? a.isNotable
          ? -1
          : 1
        : b.obsDt.localeCompare(a.obsDt)
    );
  }, [selectedEBirdHotspot, ebirdBundle]);

  async function handleOpenEBirdSightingSpecies(sighting: EBirdSightingRecord) {
    if (!onSelectOfficialSpecies) return;
    try {
      const all = await loadAllOfficialBiodiversity();
      const exact = sighting.sciName.trim().toLowerCase();
      const bin = normalizeBinomialKey(sighting.sciName);
      const hit = all.find(
        (m) =>
          m.ebirdSpeciesCode === sighting.speciesCode ||
          m.scientificName.trim().toLowerCase() === exact ||
          normalizeBinomialKey(m.scientificName) === bin
      );
      if (hit) {
        onSelectOfficialSpecies(hit);
        return;
      }
    } catch {
      // Fallback below
    }
    onSelectOfficialSpecies(
      buildOfficialRecordForEBirdSighting(sighting, ebirdBundle)
    );
  }

  // Allow clicking on map to pick WGS84 coordinates when adding/editing a custom spot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isPickingCoords) return;

    const onMapClick = (e: L.LeafletMouseEvent) => {
      setSpotLat(e.latlng.lat.toFixed(5));
      setSpotLng(e.latlng.lng.toFixed(5));
      setIsPickingCoords(false);
      setIsAddSpotOpen(true);
    };
    map.on('click', onMapClick);
    return () => {
      if (typeof map.off === 'function') {
        map.off('click', onMapClick);
      }
    };
  }, [isPickingCoords]);

  function openNewCustomSpotForm() {
    setIsListOpen(false);
    setIsLayerMenuOpen(false);
    onSelectSpot(null);
    setEditingCustomId(null);
    setSpotZhName('');
    setSpotEnName('');
    setSpotRegion('NT');
    setSpotDistrict('');
    setSpotHabitat('forest');
    setSpotBestMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    setSpotLat(String((userCoords?.[0] ?? HK_CENTER_COORDS[0]).toFixed(5)));
    setSpotLng(String((userCoords?.[1] ?? HK_CENTER_COORDS[1]).toFixed(5)));
    setSpotAccess('');
    setSpotNotes('');
    setSpotFormError(null);
    setIsAddSpotOpen(true);
  }

  function openEditCustomSpotForm(spot: EcoSpot) {
    setEditingCustomId(spot.id);
    setSpotZhName(spot.zhName);
    setSpotEnName(spot.enName === spot.zhName ? '' : spot.enName);
    setSpotRegion(spot.region);
    setSpotDistrict(spot.districtZh);
    setSpotHabitat(spot.primaryHabitat);
    setSpotBestMonths(
      spot.bestMonths.length > 0
        ? [...spot.bestMonths]
        : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    );
    setSpotLat(String(spot.coordinates[0]));
    setSpotLng(String(spot.coordinates[1]));
    setSpotAccess(spot.accessSummary);
    setSpotNotes(spot.ecologicalHighlights);
    setSpotFormError(null);
    setIsAddSpotOpen(true);
  }

  function handleSaveCustomSpotSubmit(e: React.FormEvent) {
    e.preventDefault();
    const latNum = Number(spotLat);
    const lngNum = Number(spotLng);
    if (!spotZhName.trim()) {
      setSpotFormError('請輸入景點名稱。');
      return;
    }
    if (
      Number.isNaN(latNum) ||
      Number.isNaN(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      setSpotFormError('請輸入有效的 WGS84 經緯度（例如香港 22.35, 114.15）。');
      return;
    }
    const existing = editingCustomId
      ? spots.find((s) => s.id === editingCustomId)
      : undefined;
    const saved = createCustomSpotPayload({
      id: editingCustomId ?? undefined,
      zhName: spotZhName,
      enName: spotEnName,
      region: spotRegion,
      districtZh: spotDistrict,
      lat: latNum,
      lng: lngNum,
      primaryHabitat: spotHabitat,
      bestMonths: spotBestMonths,
      accessSummary: spotAccess,
      ecologicalHighlights: spotNotes,
      createdAt: existing?.createdAt,
    });
    onSaveCustomSpot(saved);
    setIsAddSpotOpen(false);
    setIsPickingCoords(false);
    onSelectSpot(saved.id);
    mapRef.current?.flyTo(saved.coordinates, 14, { duration: 0.6 });
  }

  // Render color-coded habitat markers for filtered spots
  useEffect(() => {
    const group = spotMarkersRef.current;
    if (!group) return;
    group.clearLayers();

    filteredSpots.forEach((spot) => {
      const color = spot.isCustom
        ? '#D97706'
        : HABITAT_META[spot.primaryHabitat].markerColor;
      const isSelected = spot.id === selectedSpotId;

      const markerLabel = spot.isCustom
        ? '★'
        : isUnlocked && spot.featuredSpeciesIds.length > 0
          ? String(spot.featuredSpeciesIds.length)
          : '';

      const icon = L.divIcon({
        className: 'hk-eco-marker',
        html: `
          <div style="
            display:flex;align-items:center;justify-content:center;
            width:${isSelected ? '34px' : '26px'};
            height:${isSelected ? '34px' : '26px'};
            border-radius:9999px;
            background:${color};
            border:${isSelected ? '3px solid #ffffff' : '2px solid #ffffff'};
            box-shadow:0 2px 10px rgba(0,0,0,0.42);
            color:#ffffff;font-size:${isSelected ? '13px' : '11px'};font-weight:700;
            transition:all 150ms ease;
          ">${markerLabel}</div>
        `,
        iconSize: isSelected ? [34, 34] : [26, 26],
        iconAnchor: isSelected ? [17, 17] : [13, 13],
      });

      const tooltipMeta = spot.isCustom
        ? `${HABITAT_META[spot.primaryHabitat].zh} · 個人自訂景點`
        : isUnlocked && spot.featuredSpeciesIds.length > 0
          ? `${HABITAT_META[spot.primaryHabitat].zh} · ${spot.featuredSpeciesIds.length} 種代表物種`
          : `${HABITAT_META[spot.primaryHabitat].zh} · ${spot.districtZh}`;

      const marker = L.marker(spot.coordinates, { icon })
        .bindTooltip(
          `<strong>${spot.zhName}</strong><br/><span style="opacity:0.8">${tooltipMeta}</span>`,
          { direction: 'top', offset: [0, -14] }
        )
        .on('click', () => {
          setIsLayerMenuOpen(false);
          setSelectedEBirdHotspot(null);
          onSelectSpot(spot.id);
        });

      marker.addTo(group);
    });
  }, [filteredSpots, selectedSpotId, isUnlocked, onSelectSpot]);

  // Fly to selected spot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedSpot) return;
    map.flyTo(selectedSpot.coordinates, Math.max(map.getZoom(), 13), {
      duration: 0.65,
    });
  }, [selectedSpot]);

  // Fetch & draw live iNaturalist observations around selected spot
  useEffect(() => {
    const layer = liveLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!showLiveOverlay || !selectedSpot) {
      setLiveObservations([]);
      setOverlayError(null);
      return;
    }

    let cancelled = false;
    setLoadingOverlay(true);
    setOverlayError(null);

    fetchSpotNearbyObservations(
      selectedSpot.coordinates[0],
      selectedSpot.coordinates[1],
      2.2,
      undefined,
      24
    )
      .then((records) => {
        if (cancelled) return;
        setLiveObservations(records);

        records.forEach((obs) => {
          if (!obs.coordinates) return;
          const marker = L.circleMarker(obs.coordinates, {
            radius: obs.obscured ? 8 : 5.5,
            color: obs.obscured ? '#d97706' : '#059669',
            weight: obs.obscured ? 2 : 1.5,
            dashArray: obs.obscured ? '3 3' : undefined,
            fillColor: obs.obscured ? '#fbbf24' : '#34d399',
            fillOpacity: obs.obscured ? 0.35 : 0.75,
          });

          const popupHtml = `
            <div style="min-width:190px;max-width:230px;font-size:12px;line-height:1.45;">
              ${
                obs.photoUrl
                  ? `<img src="${obs.photoUrl}" alt="${obs.taxonName}" style="width:100%;height:110px;object-fit:cover;border-radius:6px;margin-bottom:6px;" />`
                  : ''
              }
              <div style="font-weight:700;">${obs.taxonPreferredCommonName}</div>
              <div style="font-style:italic;opacity:0.75;font-size:11px;">${obs.taxonName}</div>
              <div style="margin-top:4px;font-size:11px;">觀察日期：${obs.observedOn}</div>
              <div style="font-size:11px;">觀察者：${obs.userName}</div>
              ${
                obs.obscured
                  ? `<div style="margin-top:4px;padding:3px 6px;border-radius:4px;background:rgba(217,119,6,0.15);color:#b45309;font-size:10px;">⚠️ 座標已為保育目的模糊化</div>`
                  : ''
              }
              <a href="${obs.uri}" target="_blank" rel="noreferrer" style="display:inline-block;margin-top:6px;color:#1f5c43;font-weight:600;text-decoration:underline;font-size:11px;">
                於 iNaturalist 查閱原記錄 ↗
              </a>
            </div>
          `;
          marker.bindPopup(popupHtml);
          marker.addTo(layer);
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setOverlayError(
            err instanceof Error ? err.message : '未能載入 iNaturalist 點位'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOverlay(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showLiveOverlay, selectedSpot]);

  // Sync month selector whenever a new species map distribution focus arrives
  useEffect(() => {
    setDistMonth(speciesMapFocus?.initialMonth ?? 'all');
  }, [speciesMapFocus]);

  // Plot 1-click single-species Hong Kong distribution (iNaturalist research/verifiable + bird eBird sightings)
  useEffect(() => {
    const layer = speciesDistLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!isUnlocked || !speciesMapFocus) {
      setSpeciesMapPoints([]);
      setSpeciesMapTotal(null);
      setSpeciesEBirdPointsCount(0);
      setSpeciesPointsError(null);
      setLoadingSpeciesPoints(false);
      return;
    }

    let cancelled = false;
    setLoadingSpeciesPoints(true);
    setSpeciesPointsError(null);
    setSpeciesEBirdPointsCount(0);

    fetchSpeciesHKMapPoints({
      scientificName: speciesMapFocus.scientificName,
      inatTaxonId: speciesMapFocus.inatTaxonId,
      month: distMonth,
      perPage: 100,
    })
      .then((res) => {
        if (cancelled) return;
        setSpeciesMapPoints(res.observations);
        setSpeciesMapTotal(res.totalResults);

        const plottedCoords: [number, number][] = [];

        res.observations.forEach((obs) => {
          if (!obs.coordinates) return;
          plottedCoords.push(obs.coordinates);
          const isObscured =
            obs.obscured || speciesMapFocus.locationSensitivity === 'high';
          const marker = L.circleMarker(obs.coordinates, {
            radius: isObscured ? 9 : 6,
            color: isObscured ? '#d97706' : '#047857',
            weight: isObscured ? 2 : 1.5,
            dashArray: isObscured ? '3 3' : undefined,
            fillColor: isObscured ? '#fbbf24' : '#10b981',
            fillOpacity: isObscured ? 0.35 : 0.8,
          });

          const popupHtml = `
            <div style="min-width:190px;max-width:230px;font-size:12px;line-height:1.45;">
              ${
                obs.photoUrl
                  ? `<img src="${obs.photoUrl}" alt="${speciesMapFocus.zhName}" style="width:100%;height:110px;object-fit:cover;border-radius:6px;margin-bottom:6px;" />`
                  : ''
              }
              <div style="font-weight:700;">${speciesMapFocus.zhName}</div>
              <div style="font-style:italic;opacity:0.75;font-size:11px;">${speciesMapFocus.scientificName}</div>
              <div style="margin-top:4px;font-size:11px;">觀察日期：${obs.observedOn}</div>
              <div style="font-size:11px;">地點：${obs.placeGuess}</div>
              <div style="font-size:11px;">觀察者：${obs.userName}</div>
              ${
                isObscured
                  ? `<div style="margin-top:4px;padding:3px 6px;border-radius:4px;background:rgba(217,119,6,0.15);color:#b45309;font-size:10px;">⚠️ 座標已為保育目的模糊化</div>`
                  : ''
              }
              <a href="${obs.uri}" target="_blank" rel="noreferrer" style="display:inline-block;margin-top:6px;color:#1f5c43;font-weight:600;text-decoration:underline;font-size:11px;">
                於 iNaturalist 查閱原記錄 ↗
              </a>
            </div>
          `;
          marker.bindPopup(popupHtml);
          marker.addTo(layer);
        });

        // For birds, also overlay matching eBird HK recent 14-day sighting coordinates
        let ebCount = 0;
        if (speciesMapFocus.isBird && ebirdBundle) {
          const meta = findEBirdTaxonForSpecies(
            ebirdBundle,
            speciesMapFocus.scientificName,
            speciesMapFocus.ebirdSpeciesCode
          );
          const code = meta?.c || speciesMapFocus.ebirdSpeciesCode;
          if (code) {
            const ebSightings = findEBirdSightingsForSpecies(ebirdBundle, code);
            ebSightings.forEach((s) => {
              if (s.lat == null || s.lng == null) return;
              if (distMonth !== 'all') {
                const m = Number(s.obsDt.slice(5, 7));
                if (m !== distMonth) return;
              }
              ebCount++;
              plottedCoords.push([s.lat, s.lng]);
              const ebMarker = L.circleMarker([s.lat, s.lng], {
                radius: s.isNotable ? 8 : 6.5,
                color: s.isNotable ? '#b45309' : '#0369a1',
                weight: 2,
                fillColor: s.isNotable ? '#f59e0b' : '#38bdf8',
                fillOpacity: 0.85,
              });
              const ebPopup = `
                <div style="min-width:190px;max-width:230px;font-size:12px;line-height:1.45;">
                  <div style="font-weight:700;">${s.comNameZh || speciesMapFocus.zhName}</div>
                  <div style="font-size:11px;color:#0369a1;font-weight:600;">eBird 香港近 14 日目擊${s.isNotable ? ' · 罕鳥 Notable' : ''}</div>
                  <div style="margin-top:4px;font-size:11px;">地點：${s.locName}</div>
                  <div style="font-size:11px;">日期：${s.obsDt}${s.howMany != null ? ` · 數量 ${s.howMany}` : ''}</div>
                  ${
                    s.subId
                      ? `<a href="https://ebird.org/checklist/${s.subId}" target="_blank" rel="noreferrer" style="display:inline-block;margin-top:6px;color:#0369a1;font-weight:600;text-decoration:underline;font-size:11px;">於 eBird 查閱原清單 ↗</a>`
                      : ''
                  }
                </div>
              `;
              ebMarker.bindPopup(ebPopup);
              ebMarker.addTo(layer);
            });
          }
        }
        setSpeciesEBirdPointsCount(ebCount);

        const map = mapRef.current;
        if (map && plottedCoords.length > 0 && typeof map.fitBounds === 'function') {
          map.fitBounds(plottedCoords as L.LatLngBoundsExpression, {
            padding: [48, 48],
            maxZoom: 14,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSpeciesPointsError(
            err instanceof Error
              ? err.message
              : '未能載入此物種於香港嘅觀察點位'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSpeciesPoints(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isUnlocked, speciesMapFocus, distMonth, ebirdBundle]);

  // Lazy-build Tree of Life index + species list when unlocked user opens the 'iNat 探索' tab
  useEffect(() => {
    if (!isUnlocked || drawerTab !== 'inat' || exploreTreeIndex) return;
    let cancelled = false;
    loadAllOfficialBiodiversity()
      .then((all) => {
        if (!cancelled) {
          setExploreAllSpecies(all);
          setExploreTreeIndex(buildTreeOfLife(all));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isUnlocked, drawerTab, exploreTreeIndex]);

  const exploreTreeSearchHits = useMemo(() => {
    if (!exploreTreeIndex || !exploreTaxonQuery.trim()) return [];
    return searchTreeNodes(exploreTreeIndex, exploreTaxonQuery, 8);
  }, [exploreTreeIndex, exploreTaxonQuery]);

  const exploreSpeciesSearchHits = useMemo(() => {
    const q = exploreTaxonQuery.trim().toLowerCase();
    if (!q || q.length < 2 || exploreAllSpecies.length === 0) return [];
    const exactOrPrefix: OfficialChecklistSpecies[] = [];
    const contains: OfficialChecklistSpecies[] = [];
    for (const sp of exploreAllSpecies) {
      const sci = sp.scientificName.toLowerCase();
      const zh = (sp.zhName || '').toLowerCase();
      const en = (sp.enName || '').toLowerCase();
      if (sci.startsWith(q) || zh.startsWith(q) || en.startsWith(q)) {
        exactOrPrefix.push(sp);
        if (exactOrPrefix.length >= 8) break;
      } else if (
        contains.length < 8 &&
        (sci.includes(q) || zh.includes(q) || en.includes(q))
      ) {
        contains.push(sp);
      }
    }
    return [...exactOrPrefix, ...contains].slice(0, 8);
  }, [exploreAllSpecies, exploreTaxonQuery]);

  const currentMonthNum = useMemo(() => new Date().getMonth() + 1, []);

  function handleClearAreaExplore() {
    exploreRequestSeqRef.current++;
    setExploreResult(null);
    setExploreError(null);
    setExploreSummaryLabel('');
    setLoadingExplore(false);
    areaExploreLayerRef.current?.clearLayers();
  }

  async function handleRunAreaExplore(
    taxonOverride?:
      | {
          scientificName: string;
          zhName: string;
          rank: TreeTaxonRank | 'species';
          kingdom?: BioKingdom;
          nodeKey?: string;
        }
      | null
      | undefined
  ) {
    if (!isUnlocked) return;
    const activeTaxon =
      taxonOverride !== undefined ? taxonOverride : exploreTaxon;
    const reqSeq = ++exploreRequestSeqRef.current;
    setLoadingExplore(true);
    setExploreError(null);
    setExploreResult(null);
    areaExploreLayerRef.current?.clearLayers();

    try {
      let center: { lat: number; lng: number; radiusKm: number } | undefined;
      let bounds:
        | { nelat: number; nelng: number; swlat: number; swlng: number }
        | undefined;
      let placeText = '目前地圖範圍';

      if (explorePlaceMode === 'gps') {
        if (!userCoords) {
          setExploreError('請先點擊地圖右上角定位按鈕取得 GPS 座標，或改選指定景點／目前視野。');
          setLoadingExplore(false);
          return;
        }
        center = {
          lat: userCoords[0],
          lng: userCoords[1],
          radiusKm: exploreRadiusKm,
        };
        placeText = `我的附近 (${exploreRadiusKm} km)`;
      } else if (explorePlaceMode === 'viewport') {
        const map = mapRef.current;
        if (map && typeof map.getBounds === 'function') {
          const b = map.getBounds();
          bounds = {
            nelat: b.getNorthEast().lat,
            nelng: b.getNorthEast().lng,
            swlat: b.getSouthWest().lat,
            swlng: b.getSouthWest().lng,
          };
        } else {
          center = {
            lat: HK_CENTER_COORDS[0],
            lng: HK_CENTER_COORDS[1],
            radiusKm: 15,
          };
        }
      } else {
        const chosenSpot = spots.find((s) => s.id === explorePlaceMode);
        if (chosenSpot) {
          center = {
            lat: chosenSpot.coordinates[0],
            lng: chosenSpot.coordinates[1],
            radiusKm: exploreRadiusKm,
          };
          placeText = `${chosenSpot.zhName} (${exploreRadiusKm} km)`;
        }
      }

      const res = await exploreINatAreaObservations({
        bounds,
        center,
        month: exploreMonth,
        taxon: activeTaxon
          ? {
              scientificName: activeTaxon.scientificName,
              rank: activeTaxon.rank,
              kingdom: activeTaxon.kingdom,
            }
          : null,
        obsPerPage: 80,
        speciesPerPage: 60,
      });

      // Discard stale out-of-order response if a newer search was triggered
      if (reqSeq !== exploreRequestSeqRef.current) return;

      const monthLabel =
        exploreMonth === 'all' ? '全年' : `${exploreMonth}月`;
      const taxonLabel = activeTaxon
        ? activeTaxon.zhName || activeTaxon.scientificName
        : '全部生物';
      setExploreSummaryLabel(`${placeText} · ${monthLabel} · ${taxonLabel}`);

      if (res.taxonUnresolved) {
        setExploreResult(null);
        setExploreError(
          `未能於 iNaturalist 對應分類「${taxonLabel} (${activeTaxon?.scientificName ?? ''})」，已取消退回全生物查詢；請改試較上層分類或直接檢索拉丁學名。`
        );
        return;
      }

      setExploreResult(res);

      // Clear single-species focus so area explore bar & layer are clearly visible
      onClearSpeciesMapFocus?.();

      const layer = areaExploreLayerRef.current;
      if (layer) {
        layer.clearLayers();
        const coordsList: [number, number][] = [];
        res.observations.forEach((obs) => {
          if (!obs.coordinates) return;
          coordsList.push(obs.coordinates);
          const marker = L.circleMarker(obs.coordinates, {
            radius: obs.obscured ? 8.5 : 5.5,
            color: obs.obscured ? '#d97706' : '#059669',
            weight: obs.obscured ? 2 : 1.5,
            dashArray: obs.obscured ? '3 3' : undefined,
            fillColor: obs.obscured ? '#fbbf24' : '#34d399',
            fillOpacity: obs.obscured ? 0.35 : 0.8,
          });
          const popupHtml = `
            <div style="min-width:190px;max-width:230px;font-size:12px;line-height:1.45;">
              ${
                obs.photoUrl
                  ? `<img src="${obs.photoUrl}" alt="${obs.taxonName}" style="width:100%;height:110px;object-fit:cover;border-radius:6px;margin-bottom:6px;" />`
                  : ''
              }
              <div style="font-weight:700;">${obs.taxonPreferredCommonName}</div>
              <div style="font-style:italic;opacity:0.75;font-size:11px;">${obs.taxonName}</div>
              <div style="margin-top:4px;font-size:11px;">觀察日期：${obs.observedOn}</div>
              <div style="font-size:11px;">觀察者：${obs.userName}</div>
              ${
                obs.obscured
                  ? `<div style="margin-top:4px;padding:3px 6px;border-radius:4px;background:rgba(217,119,6,0.15);color:#b45309;font-size:10px;">⚠️ 座標已為保育目的模糊化</div>`
                  : ''
              }
              <a href="${obs.uri}" target="_blank" rel="noreferrer" style="display:inline-block;margin-top:6px;color:#1f5c43;font-weight:600;text-decoration:underline;font-size:11px;">
                於 iNaturalist 查閱原記錄 ↗
              </a>
            </div>
          `;
          marker.bindPopup(popupHtml);
          marker.addTo(layer);
        });

        const map = mapRef.current;
        if (
          map &&
          center &&
          coordsList.length > 0 &&
          typeof map.fitBounds === 'function'
        ) {
          map.fitBounds(coordsList as L.LatLngBoundsExpression, {
            padding: [48, 48],
            maxZoom: 14,
          });
        } else if (map && center) {
          map.flyTo([center.lat, center.lng], 13, { duration: 0.6 });
        }
      }
    } catch (err) {
      if (reqSeq !== exploreRequestSeqRef.current) return;
      setExploreError(
        err instanceof Error ? err.message : '未能查詢 iNaturalist 香港記錄'
      );
    } finally {
      if (reqSeq === exploreRequestSeqRef.current) {
        setLoadingExplore(false);
      }
    }
  }

  async function handleOpenExploredSpecies(sp: GenusHKPhotoSpecies) {
    if (!onSelectOfficialSpecies) return;
    try {
      const all =
        exploreAllSpecies.length > 0
          ? exploreAllSpecies
          : await loadAllOfficialBiodiversity();
      const exact = sp.scientificName.trim().toLowerCase();
      const bin = normalizeBinomialKey(sp.scientificName);
      const hit = all.find(
        (m) =>
          m.scientificName.trim().toLowerCase() === exact ||
          normalizeBinomialKey(m.scientificName) === bin
      );
      if (hit) {
        onSelectOfficialSpecies(hit);
        return;
      }
    } catch {
      // Proceed to open traceable iNat supplementary species detail modal
    }
    const contextNode =
      exploreTaxon?.nodeKey && exploreTreeIndex
        ? exploreTreeIndex.byKey[exploreTaxon.nodeKey] ?? null
        : null;
    onSelectOfficialSpecies(
      buildINatSupplementarySpecies({
        inat: sp,
        treeIndex: exploreTreeIndex,
        contextNode,
        fallbackTaxon: exploreTaxon,
      })
    );
  }

  // Render user GPS location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      map.removeLayer(userMarkerRef.current);
      userMarkerRef.current = null;
    }
    if (userCoords) {
      userMarkerRef.current = L.circleMarker(userCoords, {
        radius: 8,
        color: '#2563eb',
        weight: 3,
        fillColor: '#60a5fa',
        fillOpacity: 0.7,
      })
        .bindTooltip('你的目前位置')
        .addTo(map);
      map.flyTo(userCoords, 12, { duration: 0.7 });
    }
  }, [userCoords]);

  function handleLocateUser() {
    if (!navigator.geolocation) {
      setGeoError('此瀏覽器唔支援地理定位功能。');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
      },
      () => {
        setGeoError('未能取得定位（可能已拒絕權限），可繼續直接瀏覽全港生態地圖。');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  // Consolidated single status banner message (prevents multi-banner overlap on iPhone)
  const activeToast = geoError
    ? { kind: 'warn' as const, text: geoError, onDismiss: () => setGeoError(null) }
    : overlayError
      ? {
          kind: 'error' as const,
          text: `即時點位載入提示：${overlayError}`,
          onDismiss: () => setOverlayError(null),
        }
      : loadingOverlay
        ? {
            kind: 'info' as const,
            text: '正在載入附近 iNaturalist 研究級觀察點位…',
            onDismiss: null,
          }
        : null;

  const hasActiveListFilters =
    regionFilter !== 'all' || habitatFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[var(--bg-muted)]"
      data-testid="full-viewport-map"
    >
      {/* 100% Full-Viewport Map Canvas */}
      <div
        ref={mapContainerRef}
        className="h-full w-full"
        aria-label="香港生態景點全視窗互動地圖"
      />

      {/* Top-Left Compact Floating Control: Spot List Drawer Trigger + Add Custom Spot */}
      <div className="pointer-events-none absolute left-3 top-3 z-[400] flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setIsLayerMenuOpen(false);
            setIsAddSpotOpen(false);
            setIsListOpen((v) => !v);
          }}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-md backdrop-blur-sm hover:bg-[var(--accent-soft)]"
          aria-expanded={isListOpen}
          aria-label="開啟或收合香港生態景點清單"
        >
          <List className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
          <span>景點清單</span>
          <span className="rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono-sci text-[11px] text-[var(--accent-primary)]">
            {filteredSpots.length}
          </span>
          {hasActiveListFilters && (
            <span
              className="h-2 w-2 rounded-full bg-amber-500"
              title="已套用景點篩選"
            />
          )}
          {isUnlocked && showEBirdHotspots && (
            <span
              className="h-2 w-2 rounded-full bg-sky-500"
              title="地圖正顯示 eBird 熱點圖層"
            />
          )}
          {isUnlocked && showSssiLayer && (
            <span
              className="h-2 w-2 rounded-full bg-violet-500"
              title="地圖正顯示 SSSI 保育地圖層"
            />
          )}
        </button>

        <button
          type="button"
          onClick={openNewCustomSpotForm}
          className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)] px-2.5 py-2 text-xs font-semibold text-white shadow-md hover:bg-[var(--accent-primary-hover)] dark:text-[#0c1210]"
          aria-label="新增自訂生態景點"
          title="新增個人自訂生態景點"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">新增景點</span>
        </button>
      </div>

      {/* Top-Right Compact Floating Control Pill: Layers + GPS + Reset (z-[430] stays ABOVE top-16 distribution/explore bars!) */}
      <div className="pointer-events-none absolute right-3 top-3 z-[430] flex flex-col items-end gap-1.5">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-1 shadow-md backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setIsLayerMenuOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isLayerMenuOpen
                ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
            }`}
            aria-label="切換地圖底圖圖層"
            aria-expanded={isLayerMenuOpen}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{MAP_TILE_LAYERS[layerId].label}</span>
          </button>

          <button
            type="button"
            onClick={handleLocateUser}
            disabled={locating}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] disabled:opacity-50"
            aria-label="定位查看附近景點"
            title="使用瀏覽器定位查看附近景點"
          >
            {locating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            ) : (
              <Navigation className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden md:inline">附近</span>
          </button>

          <button
            type="button"
            onClick={() => {
              mapRef.current?.flyTo(HK_CENTER_COORDS, 11, { duration: 0.6 });
            }}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            aria-label="重設全港視野"
            title="重設全港視野"
          >
            <Compass className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">全港</span>
          </button>
        </div>

        {/* Layer Switcher Dropdown */}
        {isLayerMenuOpen && (
          <div className="pointer-events-auto w-40 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/98 p-1.5 shadow-xl backdrop-blur-sm">
            {(Object.keys(MAP_TILE_LAYERS) as MapLayerId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setLayerId(id);
                  setIsLayerMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                  layerId === id
                    ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <span>{MAP_TILE_LAYERS[id].label}</span>
                {layerId === id && <span className="text-[10px]">✓</span>}
              </button>
            ))}
            {isUnlocked && sssiBundle && (
              <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowSssiLayer((v) => !v);
                    setIsLayerMenuOpen(false);
                  }}
                  aria-pressed={showSssiLayer}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                    showSssiLayer
                      ? 'bg-violet-600 text-white'
                      : 'text-violet-700 hover:bg-violet-500/10 dark:text-violet-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    SSSI ({sssiBundle.totalActiveCount})
                  </span>
                  {showSssiLayer && <span className="text-[10px]">✓</span>}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Map Coordinate Picker Banner */}
      {isPickingCoords && (
        <div className="pointer-events-none absolute inset-x-3 top-16 z-[420] flex justify-center">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-amber-500/60 bg-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-lg">
            <Crosshair className="h-4 w-4 shrink-0" />
            <span>請直接點擊地圖選取新景點位置</span>
            <button
              type="button"
              onClick={() => {
                setIsPickingCoords(false);
                setIsAddSpotOpen(true);
              }}
              className="ml-1 rounded-full bg-black/20 px-2 py-0.5 text-[11px] hover:bg-black/30"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* 1-Click Single-Species HK Distribution Floating Bar (non-overlapping top-16 slot) */}
      {isUnlocked && speciesMapFocus && !isPickingCoords && (
        <div className="pointer-events-none absolute inset-x-3 top-16 z-[415] flex justify-center">
          <div
            role="region"
            aria-label="物種香港記錄分佈圖層控制條"
            className="pointer-events-auto flex w-full max-w-xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-600/40 bg-[var(--bg-surface)]/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="truncate font-bold text-[var(--text-primary)]">
                  {speciesMapFocus.zhName}
                </span>
                <span className="hidden truncate font-mono-sci text-[10px] italic text-[var(--text-muted)] sm:inline">
                  {speciesMapFocus.scientificName}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                {loadingSpeciesPoints ? (
                  <span className="inline-flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" /> 正在載入香港觀察座標…
                  </span>
                ) : speciesPointsError ? (
                  <span className="text-[var(--danger)]">{speciesPointsError}</span>
                ) : (
                  <>
                    已標繪 iNat{' '}
                    <strong className="font-mono-sci">
                      {speciesMapPoints.length}
                    </strong>{' '}
                    筆
                    {speciesMapTotal != null &&
                    speciesMapTotal > speciesMapPoints.length
                      ? `（全港共 ${speciesMapTotal.toLocaleString()} 筆）`
                      : ''}
                    {speciesEBirdPointsCount > 0
                      ? ` ＋ eBird ${speciesEBirdPointsCount} 筆`
                      : ''}
                    {speciesMapPoints.some((o) => o.obscured) ||
                    speciesMapFocus.locationSensitivity === 'high'
                      ? ' · 含保育模糊點位'
                      : ''}
                  </>
                )}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <select
                aria-label="地圖物種分佈月份篩選"
                value={distMonth === 'all' ? 'all' : String(distMonth)}
                onChange={(e) =>
                  setDistMonth(
                    e.target.value === 'all' ? 'all' : Number(e.target.value)
                  )
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
              >
                <option value="all">全年</option>
                {MONTH_LABELS.map((label, idx) => (
                  <option key={label} value={String(idx + 1)}>
                    {label}
                  </option>
                ))}
              </select>

              {onClearSpeciesMapFocus && (
                <button
                  type="button"
                  onClick={onClearSpeciesMapFocus}
                  aria-label="清除物種分佈圖層"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <X className="h-3.5 w-3.5" /> 清除
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* iNaturalist Area Explore Floating Summary Bar (non-overlapping top-16 slot) */}
      {isUnlocked && exploreResult && !speciesMapFocus && !isPickingCoords && (
        <div className="pointer-events-none absolute inset-x-3 top-16 z-[415] flex justify-center">
          <div
            role="region"
            aria-label="iNaturalist 地圖探索結果控制條"
            className="pointer-events-auto flex w-full max-w-xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-600/40 bg-[var(--bg-surface)]/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-[var(--text-primary)]">
                iNat 探索：{exploreSummaryLabel}
              </p>
              <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                已標繪 <strong className="font-mono-sci">{exploreResult.observations.length}</strong> 筆點位 · 涵蓋{' '}
                <strong className="font-mono-sci">{exploreResult.totalSpecies.toLocaleString()}</strong> 種
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('inat');
                  setIsListOpen(true);
                }}
                className="rounded-lg border border-teal-500/40 bg-teal-500/10 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-500/20 dark:text-teal-300"
              >
                物種清單
              </button>
              <button
                type="button"
                onClick={handleClearAreaExplore}
                aria-label="清除地圖探索圖層"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
              >
                <X className="h-3.5 w-3.5" /> 清除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Non-Overlapping Floating Status Toast (iPhone Narrow-Screen Safe) */}
      {!isPickingCoords && !speciesMapFocus && !exploreResult && activeToast && (
        <div className="pointer-events-none absolute inset-x-3 top-16 z-[410] flex justify-center">
          <div
            role="status"
            className={`pointer-events-auto flex max-w-md items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs shadow-md backdrop-blur-sm ${
              activeToast.kind === 'error'
                ? 'border-red-500/40 bg-[var(--danger-soft)] text-[var(--danger)]'
                : activeToast.kind === 'warn'
                  ? 'border-amber-500/40 bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)]'
            }`}
          >
            <span className="truncate">{activeToast.text}</span>
            {activeToast.onDismiss && (
              <button
                type="button"
                onClick={activeToast.onDismiss}
                className="shrink-0 rounded-full p-0.5 hover:bg-black/10"
                aria-label="關閉提示"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom-Left Collapsible Habitat Legend (safe-area aware, no narrow-screen collision) */}
      <div className="pointer-events-none absolute bottom-4 left-3 z-[400] pb-[env(safe-area-inset-bottom)]">
        {isLegendOpen && (
          <div className="pointer-events-auto mb-2 w-56 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-3 text-[11px] shadow-xl backdrop-blur-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">
                生境標記圖例
              </span>
              <button
                type="button"
                onClick={() => setIsLegendOpen(false)}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
                aria-label="收合圖例"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[var(--text-secondary)]">
              {(Object.keys(HABITAT_META) as HabitatType[]).map((h) => (
                <span key={h} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: HABITAT_META[h].markerColor }}
                  />
                  <span className="truncate">{HABITAT_META[h].zh}</span>
                </span>
              ))}
            </div>
            {(showLiveOverlay || showEBirdHotspots || showSssiLayer || selectedSssi || speciesMapFocus || exploreResult) && (
              <div className="mt-2.5 space-y-1 border-t border-[var(--border-subtle)] pt-2">
                {(showSssiLayer || selectedSssi) && (
                  <div className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
                    <span className="h-2.5 w-2.5 rounded-full border border-violet-800 bg-violet-500 shrink-0" />
                    <span>SSSI 具特殊科學價值地點</span>
                  </div>
                )}
                {showEBirdHotspots && (
                  <div className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                    <span className="h-2.5 w-2.5 rounded-full border border-sky-700 bg-sky-400 shrink-0" />
                    <span>eBird 香港觀鳥熱點</span>
                  </div>
                )}
                {(showLiveOverlay || speciesMapFocus || exploreResult) && (
                  <>
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>iNat 公開點位</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                      <span className="h-2.5 w-2.5 rounded-full border border-dashed border-amber-600 bg-amber-400/50 shrink-0" />
                      <span>保育模糊點位 (Obscured)</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsLegendOpen((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] shadow-md backdrop-blur-sm hover:bg-[var(--bg-muted)]"
          aria-expanded={isLegendOpen}
        >
          <Info className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>圖例</span>
        </button>
      </div>

      {/* Collapsible Left Floating Spot List Drawer (Closed by default -> Pure Full Map) */}
      {isListOpen && (
        <>
          <div
            className="absolute inset-0 z-[440] bg-black/30 lg:hidden"
            onClick={() => setIsListOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="香港生態熱點篩選清單"
            className="absolute bottom-3 left-3 top-3 z-[450] flex w-[min(86vw,340px)] flex-col gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/98 p-4 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                  {drawerTab === 'sssi' && isUnlocked
                    ? '香港 SSSI 保育登記冊'
                    : drawerTab === 'ebird' && isUnlocked
                      ? 'eBird 香港觀鳥熱點'
                      : drawerTab === 'inat' && isUnlocked
                        ? 'iNaturalist 地圖探索'
                        : '香港生態熱點'}
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {drawerTab === 'sssi' && isUnlocked && sssiBundle
                    ? `符合 ${filteredSssiSites.length} / ${sssiBundle.totalActiveCount} 個規劃署現行 SSSI`
                    : drawerTab === 'ebird' && isUnlocked && ebirdBundle
                      ? `符合 ${filteredEBirdHotspots.length} / ${ebirdBundle.hotspots.length} 個官方觀鳥熱點`
                      : drawerTab === 'inat' && isUnlocked
                        ? '按地點、出現月份與生命樹分類標繪香港紀錄'
                        : `共 ${filteredSpots.length} / ${spots.length} 個經核實景點`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsListOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
                aria-label="關閉景點清單"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isUnlocked && (
              <div
                role="tablist"
                aria-label="景點清單分類切換"
                className={`grid gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-1 text-[10.5px] ${
                  ebirdBundle && ebirdBundle.hotspots.length > 0
                    ? 'grid-cols-4'
                    : 'grid-cols-3'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === 'eco'}
                  onClick={() => setDrawerTab('eco')}
                  className={`rounded-lg px-1 py-1.5 font-semibold transition-colors ${
                    drawerTab === 'eco'
                      ? 'bg-[var(--accent-primary)] text-white shadow-xs dark:text-[#0c1210]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  精選 ({filteredSpots.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={drawerTab === 'sssi'}
                  onClick={() => setDrawerTab('sssi')}
                  className={`inline-flex items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 font-semibold transition-colors ${
                    drawerTab === 'sssi'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-violet-700 hover:bg-violet-500/10 dark:text-violet-300'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    SSSI{sssiBundle ? `(${sssiBundle.totalActiveCount})` : ''}
                  </span>
                </button>
                {ebirdBundle && ebirdBundle.hotspots.length > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-label="eBird 熱點"
                    aria-selected={drawerTab === 'ebird'}
                    onClick={() => setDrawerTab('ebird')}
                    className={`inline-flex items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 font-semibold transition-colors ${
                      drawerTab === 'ebird'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-sky-700 hover:bg-sky-500/10 dark:text-sky-300'
                    }`}
                  >
                    <Bird className="h-3 w-3 shrink-0" />
                    <span className="truncate">eBird</span>
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-label="iNat 探索"
                  aria-selected={drawerTab === 'inat'}
                  onClick={() => setDrawerTab('inat')}
                  className={`inline-flex items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 font-semibold transition-colors ${
                    drawerTab === 'inat'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-teal-700 hover:bg-teal-500/10 dark:text-teal-300'
                  }`}
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="truncate">iNat</span>
                </button>
              </div>
            )}

            {drawerTab === 'sssi' && isUnlocked ? (
              <div className="flex min-h-0 flex-1 flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSssiLayer((v) => !v)}
                  aria-pressed={showSssiLayer}
                  aria-label="喺地圖顯示全部 67 個 SSSI 保育地"
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    showSssiLayer
                      ? 'border-violet-600 bg-violet-600 text-white'
                      : 'border-violet-500/35 bg-violet-500/10 text-violet-800 hover:bg-violet-500/15 dark:text-violet-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    喺地圖顯示全部 SSSI 標記
                  </span>
                  <span className="rounded-full bg-black/15 px-2 py-0.5 text-[10px]">
                    {showSssiLayer ? '已開啟' : '已關閉'}
                  </span>
                </button>

                <input
                  type="search"
                  value={sssiSearchQuery}
                  onChange={(e) => setSssiSearchQuery(e.target.value)}
                  placeholder="搜尋 SSSI 名稱、編號、分區或物種（如沙羅洞、深灣）…"
                  aria-label="搜尋香港具特殊科學價值地點"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-violet-500 focus:outline-none"
                />

                <div className="flex flex-wrap gap-1 text-[10px]">
                  {(['all', 'NT', 'Islands', 'HKI', 'KLN'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSssiRegionFilter(r)}
                      className={`rounded-full px-2 py-0.5 font-medium transition-colors ${
                        sssiRegionFilter === r
                          ? 'bg-violet-600 text-white'
                          : 'bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:bg-[var(--border-subtle)]'
                      }`}
                    >
                      {r === 'all' ? '全港' : REGION_META[r].zh}
                    </button>
                  ))}
                </div>

                <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                  {!sssiBundle ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin" /> 正在解密規劃署 SSSI 登記冊…
                    </div>
                  ) : filteredSssiSites.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
                      找不到符合條件嘅 SSSI 地點。
                    </p>
                  ) : (
                    filteredSssiSites.map((site) => {
                      const isSel = selectedSssi?.code === site.code;
                      return (
                        <button
                          key={site.code}
                          type="button"
                          onClick={() => {
                            onSelectSpot(null);
                            setSelectedEBirdHotspot(null);
                            setShowInlineSssiMap(false);
                            setSssiMapError(null);
                            setSelectedSssi(site);
                            setShowSssiLayer(true);
                            mapRef.current?.flyTo(site.coordinates, 14, {
                              duration: 0.65,
                            });
                            if (window.innerWidth < 1024) {
                              setIsListOpen(false);
                            }
                          }}
                          className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                            isSel
                              ? 'border-violet-600 bg-violet-500/10'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-violet-400'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="shrink-0 rounded bg-violet-600/15 px-1.5 py-0.5 font-mono-sci text-[10px] font-bold text-violet-800 dark:text-violet-300">
                                  #{site.code}
                                </span>
                                <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                                  {site.zhName}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                                {site.enName}
                              </p>
                            </div>
                            {site.areaHa != null && (
                              <span className="shrink-0 rounded-full bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono-sci text-[10px] text-[var(--text-secondary)]">
                                {site.areaHa} ha
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                            <span>{site.districtZh}</span>
                            <span>·</span>
                            <span>指定：{site.designatedDate}</span>
                            {site.mentionedSpecies.length > 0 && (
                              <span className="rounded bg-emerald-500/10 px-1.5 py-0.2 font-medium text-emerald-700 dark:text-emerald-300">
                                {site.mentionedSpecies.length} 種記錄物種
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : drawerTab === 'inat' && isUnlocked ? (
              <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1 text-xs">
                {/* 1. Location / Viewport / GPS + Radius */}
                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                  <label
                    htmlFor="map-explore-place"
                    className="block text-[11px] font-bold text-[var(--text-secondary)]"
                  >
                    1. 探索地點範圍
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      id="map-explore-place"
                      aria-label="地圖探索地點選擇"
                      value={explorePlaceMode}
                      onChange={(e) => setExplorePlaceMode(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="viewport">🗺️ 目前地圖視野範圍</option>
                      <option value="gps">
                        📍 我的 GPS 附近{userCoords ? '' : '（請先按定位）'}
                      </option>
                      {spots.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.isCustom ? `★ ${sp.zhName}` : sp.zhName} ({sp.districtZh})
                        </option>
                      ))}
                    </select>
                    {explorePlaceMode !== 'viewport' && (
                      <select
                        aria-label="地圖探索半徑"
                        value={String(exploreRadiusKm)}
                        onChange={(e) =>
                          setExploreRadiusKm(Number(e.target.value))
                        }
                        className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono-sci text-xs"
                      >
                        <option value="1">1 km</option>
                        <option value="3">3 km</option>
                        <option value="5">5 km</option>
                        <option value="10">10 km</option>
                      </select>
                    )}
                  </div>
                </div>

                {/* 2. Month (1-12 / This Month) */}
                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                  <label
                    htmlFor="map-explore-month"
                    className="block text-[11px] font-bold text-[var(--text-secondary)]"
                  >
                    2. 出現月份
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      id="map-explore-month"
                      aria-label="地圖探索出現月份"
                      value={exploreMonth === 'all' ? 'all' : String(exploreMonth)}
                      onChange={(e) =>
                        setExploreMonth(
                          e.target.value === 'all'
                            ? 'all'
                            : Number(e.target.value)
                        )
                      }
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="all">全年 (1–12月)</option>
                      {MONTH_LABELS.map((label, idx) => (
                        <option key={label} value={String(idx + 1)}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setExploreMonth((m) =>
                          m === currentMonthNum ? 'all' : currentMonthNum
                        )
                      }
                      className={`shrink-0 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                        exploreMonth === currentMonthNum
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      本月
                    </button>
                  </div>
                </div>

                {/* 3. Tree of Life Taxon Filter (Quick Pills + Full Tree Search) */}
                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-secondary)]">
                      <GitFork className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                      3. 生命樹分類 Filter
                    </span>
                    {exploreTaxon && (
                      <button
                        type="button"
                        onClick={() => {
                          setExploreTaxon(null);
                          setExploreTaxonQuery('');
                          void handleRunAreaExplore(null);
                        }}
                        className="text-[10px] font-semibold text-teal-700 hover:underline dark:text-teal-300"
                      >
                        清除分類
                      </button>
                    )}
                  </div>

                  {/* Quick Common Taxon Presets */}
                  <div className="flex flex-wrap gap-1 text-[10px]">
                    {(
                      [
                        { label: '全部', val: null },
                        {
                          label: '鳥類',
                          val: {
                            scientificName: 'Aves',
                            zhName: '鳥綱',
                            rank: 'class' as TreeTaxonRank,
                            kingdom: 'Animalia' as BioKingdom,
                          },
                        },
                        {
                          label: '兩棲',
                          val: {
                            scientificName: 'Amphibia',
                            zhName: '兩棲綱',
                            rank: 'class' as TreeTaxonRank,
                            kingdom: 'Animalia' as BioKingdom,
                          },
                        },
                        {
                          label: '爬行',
                          val: {
                            scientificName: 'Reptilia',
                            zhName: '爬行綱',
                            rank: 'class' as TreeTaxonRank,
                            kingdom: 'Animalia' as BioKingdom,
                          },
                        },
                        {
                          label: '蝶／蛾',
                          val: {
                            scientificName: 'Lepidoptera',
                            zhName: '鱗翅目',
                            rank: 'order' as TreeTaxonRank,
                            kingdom: 'Animalia' as BioKingdom,
                          },
                        },
                        {
                          label: '蜻蜓',
                          val: {
                            scientificName: 'Odonata',
                            zhName: '蜻蛉目',
                            rank: 'order' as TreeTaxonRank,
                            kingdom: 'Animalia' as BioKingdom,
                          },
                        },
                        {
                          label: '蜘蛛',
                          val: {
                            scientificName: 'Araneae',
                            zhName: '蜘蛛目',
                            rank: 'order' as TreeTaxonRank,
                            kingdom: 'Animalia' as BioKingdom,
                          },
                        },
                        {
                          label: '植物',
                          val: {
                            scientificName: 'Plantae',
                            zhName: '植物界',
                            rank: 'kingdom' as TreeTaxonRank,
                            kingdom: 'Plantae' as BioKingdom,
                          },
                        },
                      ] as const
                    ).map((preset) => {
                      const active =
                        preset.val === null
                          ? exploreTaxon === null
                          : exploreTaxon?.scientificName ===
                            preset.val.scientificName;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setExploreTaxon(preset.val);
                            setExploreTaxonQuery('');
                            void handleRunAreaExplore(preset.val);
                          }}
                          className={`rounded-full px-2 py-0.5 font-medium transition-colors ${
                            active
                              ? 'bg-teal-600 text-white'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Full Tree of Life Node + Species Search */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-[var(--text-muted)]" />
                    <input
                      type="search"
                      value={exploreTaxonQuery}
                      onChange={(e) => setExploreTaxonQuery(e.target.value)}
                      placeholder="搜尋任意生命樹分類或單一物種（如鳳蝶科、Chilades、紫灰蝶）…"
                      aria-label="地圖探索搜尋生命樹分類"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 pl-6 pr-2 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                    {(exploreTreeSearchHits.length > 0 ||
                      exploreSpeciesSearchHits.length > 0) && (
                      <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-md">
                        {exploreTreeSearchHits.map((n) => (
                          <button
                            key={n.key}
                            type="button"
                            onClick={() => {
                              const nextTaxon = {
                                scientificName: n.scientificName,
                                zhName: n.zhName || n.scientificName,
                                rank: n.rank,
                                kingdom: n.kingdom,
                                nodeKey: n.key,
                              };
                              setExploreTaxon(nextTaxon);
                              setExploreTaxonQuery('');
                              void handleRunAreaExplore(nextTaxon);
                            }}
                            className="flex w-full items-center justify-between gap-1 rounded px-2 py-1 text-left text-[11px] hover:bg-teal-500/10"
                          >
                            <span className="truncate font-medium text-[var(--text-primary)]">
                              [{TREE_RANK_META[n.rank].zh}]{' '}
                              {n.zhName || n.scientificName}{' '}
                              <span className="italic opacity-70">
                                {n.scientificName}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono-sci text-[9px] text-[var(--text-muted)]">
                              {n.speciesCount}
                            </span>
                          </button>
                        ))}
                        {exploreSpeciesSearchHits.map((sp) => (
                          <button
                            key={`sp-${sp.id}`}
                            type="button"
                            onClick={() => {
                              const nextTaxon = {
                                scientificName: sp.scientificName,
                                zhName: sp.zhName || sp.scientificName,
                                rank: 'species' as const,
                                kingdom: sp.kingdom,
                              };
                              setExploreTaxon(nextTaxon);
                              setExploreTaxonQuery('');
                              void handleRunAreaExplore(nextTaxon);
                            }}
                            className="flex w-full items-center justify-between gap-1 rounded px-2 py-1 text-left text-[11px] hover:bg-emerald-500/10"
                          >
                            <span className="truncate font-medium text-[var(--text-primary)]">
                              [種] {sp.zhName || sp.scientificName}{' '}
                              <span className="italic opacity-70">
                                {sp.scientificName}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono-sci text-[9px] text-emerald-700 dark:text-emerald-300">
                              物種
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {exploreTaxon && (
                    <p className="rounded-md bg-teal-500/12 px-2 py-1 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                      已選分類：[
                      {exploreTaxon.rank === 'species'
                        ? '種'
                        : TREE_RANK_META[exploreTaxon.rank].zh}
                      ] {exploreTaxon.zhName} ({exploreTaxon.scientificName})
                    </p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={loadingExplore}
                    onClick={() => void handleRunAreaExplore()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
                  >
                    {loadingExplore ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    搜尋並顯示於地圖
                  </button>
                  {exploreResult && (
                    <button
                      type="button"
                      onClick={handleClearAreaExplore}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    >
                      清除
                    </button>
                  )}
                </div>

                {exploreError && (
                  <p className="rounded-lg bg-[var(--danger-soft)] px-2.5 py-1.5 text-[11px] text-[var(--danger)]">
                    {exploreError}
                  </p>
                )}

                {/* Explored Species List */}
                {exploreResult && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="min-w-0 truncate font-semibold text-[var(--text-secondary)]">
                        此範圍物種紀錄（{exploreResult.totalSpecies.toLocaleString()} 種）
                      </span>
                      <a
                        href={exploreResult.inatExploreUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-teal-700 hover:underline dark:text-teal-300"
                      >
                        iNat 原頁 <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    {exploreSummaryLabel && (
                      <p className="text-[10px] text-[var(--text-muted)]">
                        目前顯示：{exploreSummaryLabel}
                      </p>
                    )}
                    {exploreResult.species.length > 0 ? (
                      <div className="space-y-1.5">
                        {exploreResult.species.map((sp) => (
                          <button
                            key={sp.inatTaxonId}
                            type="button"
                            onClick={() => handleOpenExploredSpecies(sp)}
                            className="flex w-full items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-left transition-colors hover:border-teal-500"
                          >
                            {sp.photoUrl ? (
                              <img
                                src={sp.photoUrl}
                                alt={sp.commonName || sp.scientificName}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 shrink-0 rounded-lg object-cover bg-[var(--bg-muted)]"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-muted)] text-[9px] text-[var(--text-muted)]">
                                無圖
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                                {sp.commonName || sp.scientificName}
                              </p>
                              <p className="truncate font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                                {sp.scientificName}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-teal-500/15 px-2 py-0.5 font-mono-sci text-[10px] font-bold text-teal-800 dark:text-teal-300">
                              {sp.hkObsCount} 筆
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-lg border border-dashed border-[var(--border-subtle)] py-6 text-center text-[11px] text-[var(--text-muted)]">
                        此地點／月份／分類條件下暫無 iNaturalist 香港紀錄，可嘗試放寬半徑或改選全年。
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : drawerTab === 'ebird' && isUnlocked && ebirdBundle ? (
              <>
                {/* Toggle cyan eBird hotspot markers directly from inside Spot List */}
                <button
                  type="button"
                  onClick={() => setShowEBirdHotspots((v) => !v)}
                  aria-pressed={showEBirdHotspots}
                  aria-label="喺地圖顯示 eBird 熱點藍點"
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    showEBirdHotspots
                      ? 'border-sky-600 bg-sky-600 text-white'
                      : 'border-sky-500/35 bg-sky-500/10 text-sky-800 hover:bg-sky-500/15 dark:text-sky-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        showEBirdHotspots
                          ? 'border border-white bg-sky-300'
                          : 'border border-sky-700 bg-sky-400'
                      }`}
                    />
                    喺地圖顯示 eBird 熱點藍點
                  </span>
                  <span className="rounded-full bg-black/15 px-2 py-0.5 text-[10px]">
                    {showEBirdHotspots ? '已開啟' : '已關閉'}
                  </span>
                </button>

                <input
                  type="search"
                  value={ebirdSearchQuery}
                  onChange={(e) => {
                    setEBirdSearchQuery(e.target.value);
                    setShowAllEBirdList(false);
                  }}
                  placeholder="搜尋 eBird 熱點名稱（如米埔、蒲台、塱原）…"
                  aria-label="搜尋 eBird 香港觀鳥熱點"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
                />

                <div className="flex items-center justify-between gap-1.5 text-[11px]">
                  <span className="text-[var(--text-muted)]">排序：</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setEBirdSort('species')}
                      className={`rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                        ebirdSort === 'species'
                          ? 'bg-sky-600 text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      鳥種數多至少
                    </button>
                    <button
                      type="button"
                      disabled={!userCoords}
                      onClick={() => setEBirdSort('distance')}
                      title={
                        userCoords
                          ? '依你目前 GPS 距離由近至遠排序'
                          : '請先點擊地圖右上角定位按鈕啟用距離排序'
                      }
                      className={`rounded-full px-2.5 py-0.5 font-medium transition-colors disabled:opacity-45 ${
                        ebirdSort === 'distance' && userCoords
                          ? 'bg-sky-600 text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      距離最近
                    </button>
                  </div>
                </div>

                <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                  {(showAllEBirdList
                    ? filteredEBirdHotspots
                    : filteredEBirdHotspots.slice(0, 80)
                  ).map((h) => {
                    const active = selectedEBirdHotspot?.locId === h.locId;
                    const dist = userCoords
                      ? haversineDistanceKm(userCoords, [h.lat, h.lng])
                      : null;
                    const act = ebirdHotspotActivityMap.get(h.locId);
                    return (
                      <button
                        key={h.locId}
                        type="button"
                        onClick={() => {
                          setShowEBirdHotspots(true);
                          onSelectSpot(null);
                          setSelectedEBirdHotspot(h);
                          setIsListOpen(false);
                          mapRef.current?.flyTo(
                            [h.lat, h.lng],
                            Math.max(mapRef.current.getZoom(), 13),
                            { duration: 0.65 }
                          );
                        }}
                        className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-sky-500 bg-sky-500/10'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-sky-500/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full bg-sky-500 shrink-0" />
                              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {h.locName}
                              </span>
                            </div>
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono-sci text-[10px] text-[var(--text-muted)]">
                              <span>{h.locId}</span>
                              {h.latestObsDt && (
                                <span>· 最新 {h.latestObsDt.slice(0, 10)}</span>
                              )}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className="inline-block rounded bg-sky-500/15 px-1.5 py-0.5 font-mono-sci text-[10px] font-bold text-sky-700 dark:text-sky-300">
                              {h.numSpeciesAllTime} 種
                            </span>
                            {dist !== null && (
                              <p className="mt-0.5 text-[10px] font-medium text-[var(--accent-primary)]">
                                約 {formatDistanceKm(dist)}
                              </p>
                            )}
                          </div>
                        </div>
                        {act && (act.notableCount > 0 || act.recentCount > 0) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {act.notableCount > 0 && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 dark:text-amber-300">
                                近14日罕鳥 {act.notableCount}
                              </span>
                            )}
                            {act.recentCount > 0 && (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
                                近14日鳥訊 {act.recentCount}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}

                  {!showAllEBirdList && filteredEBirdHotspots.length > 80 && (
                    <button
                      type="button"
                      onClick={() => setShowAllEBirdList(true)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 text-center text-xs font-semibold text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                    >
                      顯示全部 {filteredEBirdHotspots.length} 個 eBird 熱點
                    </button>
                  )}

                  {filteredEBirdHotspots.length === 0 && (
                    <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                      沒有符合「{ebirdSearchQuery}」嘅 eBird 熱點。
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜尋景點中文／英文名或地區…"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />

                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'NT', 'HKI', 'Islands'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRegionFilter(r)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        regionFilter === r
                          ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                      }`}
                    >
                      {r === 'all' ? '全港區域' : REGION_META[r].zh}
                    </button>
                  ))}
                  {isUnlocked && reelsSpotsCount > 0 && (
                    <button
                      type="button"
                      aria-pressed={onlyReelsSpots}
                      onClick={() => setOnlyReelsSpots((v) => !v)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        onlyReelsSpots
                          ? 'bg-emerald-600 text-white'
                          : 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300'
                      }`}
                    >
                      Reels 2020 蜻蜓調查點 ({reelsSpotsCount})
                    </button>
                  )}
                </div>

                <select
                  aria-label="生境類型篩選"
                  value={habitatFilter}
                  onChange={(e) =>
                    setHabitatFilter(e.target.value as HabitatType | 'all')
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="all">全部生境類型</option>
                  {(Object.keys(HABITAT_META) as HabitatType[]).map((h) => (
                    <option key={h} value={h}>
                      {HABITAT_META[h].zh} ({HABITAT_META[h].en})
                    </option>
                  ))}
                </select>

                <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                  {filteredSpots.map((spot) => {
                    const active = spot.id === selectedSpotId;
                    const dist = userCoords
                      ? haversineDistanceKm(userCoords, spot.coordinates)
                      : null;
                    return (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() => {
                          setSelectedEBirdHotspot(null);
                          onSelectSpot(spot.id);
                          setIsListOpen(false);
                        }}
                        className={`w-full rounded-xl border p-3 text-left transition-all ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]/70'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: spot.isCustom
                                    ? '#D97706'
                                    : HABITAT_META[spot.primaryHabitat].markerColor,
                                }}
                              />
                              <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {spot.zhName}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                              {spot.enName} · {spot.districtZh}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            {spot.isCustom ? (
                              <span className="inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                ★ 自訂
                              </span>
                            ) : isUnlocked && spot.featuredSpeciesIds.length > 0 ? (
                              <span className="inline-block rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                {spot.featuredSpeciesIds.length} 種
                              </span>
                            ) : (
                              <span className="inline-block rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                                {HABITAT_META[spot.primaryHabitat].zh}
                              </span>
                            )}
                            {dist !== null && (
                              <p className="mt-0.5 text-[10px] font-medium text-[var(--accent-primary)]">
                                約 {formatDistanceKm(dist)}
                              </p>
                            )}
                          </div>
                        </div>
                        {spot.permitRequired && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent-amber)]">
                            <AlertTriangle className="h-3 w-3" /> 須持許可證或參加導賞團
                          </p>
                        )}
                      </button>
                    );
                  })}
                  {filteredSpots.length === 0 && (
                    <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                      沒有符合條件嘅生態景點。
                    </p>
                  )}
                </div>
              </>
            )}
          </aside>
        </>
      )}

      {/* Floating Spot Detail Sheet (Desktop Right Panel / iPhone Bottom Sheet) */}
      {selectedSpot && (
        <article
          aria-label={`${selectedSpot.zhName} 景點詳情`}
          className="absolute inset-x-0 bottom-0 z-[445] flex max-h-[68dvh] flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)]/98 shadow-2xl backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:inset-x-auto lg:bottom-4 lg:right-3 lg:top-16 lg:max-h-none lg:w-[410px] lg:rounded-2xl lg:border"
        >
          {/* Mobile visual handle */}
          <div className="flex justify-center pt-2 lg:hidden">
            <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
          </div>

          <header className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="min-w-0">
              <h3 className="font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
                {selectedSpot.zhName}
              </h3>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {selectedSpot.enName}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="h-3 w-3 text-[var(--accent-primary)]" />
                  {REGION_META[selectedSpot.region].zh} · {selectedSpot.districtZh}
                </span>
                <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                  ({formatCoordinates(selectedSpot.coordinates)})
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectSpot(null)}
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] shrink-0"
              aria-label="關閉景點詳情"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
            {/* Quick Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {isUnlocked && (
                <button
                  type="button"
                  onClick={() => setShowLiveOverlay((v) => !v)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    showLiveOverlay
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--accent-soft)]'
                  }`}
                >
                  {loadingOverlay ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {showLiveOverlay
                    ? `隱藏 iNat 點位 (${liveObservations.length})`
                    : '疊加 iNat 附近觀察'}
                </button>
              )}

              <button
                type="button"
                onClick={() => onQuickNoteSpot(selectedSpot)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
              >
                <NotebookPen className="h-3.5 w-3.5" /> 寫景點筆記
              </button>

              {isUnlocked && (
                <button
                  type="button"
                  onClick={() => onQuickLogSpot(selectedSpot)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] dark:text-[#0c1210]"
                >
                  <Eye className="h-3.5 w-3.5" /> 記錄觀察
                </button>
              )}

              {selectedSpot.isCustom && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditCustomSpotForm(selectedSpot)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    aria-label="編輯自訂景點"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> 編輯
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCustomSpot(selectedSpot.id);
                      onSelectSpot(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-[var(--danger-soft)] px-2.5 py-1.5 text-xs text-[var(--danger)] hover:bg-red-500/20"
                    aria-label="刪除自訂景點"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> 刪除
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {selectedSpot.habitats.map((h) => (
                <HabitatBadge key={h} habitat={h} />
              ))}
              <span className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                {selectedSpot.conservationDesignation}
              </span>
            </div>

            {selectedSpot.permitRequired && selectedSpot.permitInfo && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-[var(--accent-amber-soft)] p-2.5 text-xs text-[var(--accent-amber)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <span className="font-semibold">進入許可證須知：</span>
                  {selectedSpot.permitInfo}
                </div>
              </div>
            )}

            <div className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <p>{selectedSpot.ecologicalHighlights}</p>
              <p className="text-[var(--text-muted)]">
                <strong>交通：</strong>
                {selectedSpot.accessSummary}
              </p>
              <p className="text-[var(--text-muted)]">
                <strong>建議季節：</strong>
                {selectedSpot.bestMonths
                  .map((m) => MONTH_LABELS[m - 1])
                  .join('、')}
              </p>
            </div>

            {/* Reels (2020) IDF No. 31 Dragonfly Survey Site Profile (Unlocked Mode only) */}
            {isUnlocked && selectedSpot.reelsSurvey && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/8 p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-900 dark:text-emerald-200">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Reels (2020) 蜻蜓重點調查點 #{selectedSpot.reelsSurvey.siteNumber}（
                    {selectedSpot.reelsSurvey.siteCode}）
                  </span>
                  {selectedSpot.reelsSurvey.conservationRank != null && (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-mono-sci text-[10px] font-bold text-white">
                      保育排名 #{selectedSpot.reelsSurvey.conservationRank} ·{' '}
                      {selectedSpot.reelsSurvey.conservationScore} 分
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 font-mono-sci text-[10px] text-[var(--text-muted)]">
                  {selectedSpot.reelsSurvey.elevationM != null && (
                    <span>海拔：{selectedSpot.reelsSurvey.elevationM} m</span>
                  )}
                  <span>GPS：{selectedSpot.reelsSurvey.gpsRaw}</span>
                  {selectedSpot.reelsSurvey.surveyDates.length > 0 && (
                    <span>
                      調查日期：{selectedSpot.reelsSurvey.surveyDates.join(', ')}
                    </span>
                  )}
                </div>

                <p className="leading-relaxed text-[11px] text-[var(--text-secondary)]">
                  {selectedSpot.reelsSurvey.summaryEn}
                </p>

                {selectedSpot.reelsSurvey.recordedSpecies.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold text-[var(--text-muted)]">
                      Reels (2020) 報告重點記錄蜻蜓（
                      {selectedSpot.reelsSurvey.recordedSpecies.length} 種，點擊查看檔案）：
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {selectedSpot.reelsSurvey.recordedSpecies.map((m) => (
                        <button
                          key={m.k}
                          type="button"
                          onClick={() => handleOpenSssiMentionedSpecies(m.s)}
                          className="rounded-md border border-emerald-500/35 bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-emerald-900 hover:bg-emerald-500/15 dark:text-emerald-200"
                        >
                          <span className="font-semibold">{m.z || m.s}</span>
                          {m.z && (
                            <span className="ml-1 font-mono-sci text-[10px] italic opacity-75">
                              {m.s}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isUnlocked && selectedSpot.featuredSpeciesIds.length > 0 && (
              <div>
                <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  此景點代表物種（點擊開啟詳情）
                </h4>
                <div className="grid grid-cols-1 gap-1.5">
                  {selectedSpot.featuredSpeciesIds.map((spId) => {
                    const sp = speciesById.get(spId);
                    if (!sp) return null;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onSelectSpecies(sp.id)}
                        className="flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-left transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]/40"
                      >
                        <img
                          src={sp.referencePhoto.url}
                          alt={sp.zhName}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-md object-cover shrink-0 bg-[var(--bg-muted)]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {sp.zhName}
                            </span>
                            <IucnBadge status={sp.iucnStatus} compact />
                          </div>
                          <p className="truncate font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                            {sp.scientificName}
                          </p>
                          <div className="mt-0.5">
                            <TaxonBadge taxon={sp.taxonGroup} />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedSpot.sources.length > 0 && (
              <div>
                <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  景點資料與座標出處
                </h4>
                <CitationList citations={selectedSpot.sources} />
              </div>
            )}
          </div>
        </article>
      )}

      {/* Floating eBird Hotspot Detail Sheet (Unlocked Mode only) */}
      {/* SSSI Detail Bottom Sheet / Right Floating Card (Unlocked Mode only) */}
      {isUnlocked && selectedSssi && !selectedSpot && !selectedEBirdHotspot && (
        <article
          aria-label={`SSSI #${selectedSssi.code} ${selectedSssi.zhName} 登記冊詳情`}
          className="absolute inset-x-0 bottom-0 z-[445] flex max-h-[68dvh] flex-col overflow-hidden rounded-t-2xl border-t border-violet-500/40 bg-[var(--bg-surface)]/98 shadow-2xl backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:inset-x-auto lg:bottom-4 lg:right-3 lg:top-16 lg:max-h-none lg:w-[420px] lg:rounded-2xl lg:border"
        >
          <div className="flex justify-center pt-2 lg:hidden">
            <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
          </div>

          <header className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-600/15 px-2 py-0.5 text-[10px] font-bold text-violet-800 dark:text-violet-300">
                  <ShieldCheck className="h-3 w-3" /> 規劃署 SSSI #{selectedSssi.code}
                </span>
                <HabitatBadge habitat={selectedSssi.primaryHabitat} />
                {selectedSssi.areaHa != null && (
                  <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--text-secondary)]">
                    約 {selectedSssi.areaHa} 公頃
                  </span>
                )}
              </div>
              <h3 className="mt-1 font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                {selectedSssi.zhName}
              </h3>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                {selectedSssi.enName}
              </p>
              <p className="mt-0.5 font-mono-sci text-[10px] text-[var(--text-muted)]">
                {selectedSssi.districtZh} · 指定日期 {selectedSssi.designatedDate} ·{' '}
                {formatCoordinates(selectedSssi.coordinates)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedSssi(null);
                setShowInlineSssiMap(false);
              }}
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] shrink-0"
              aria-label="關閉 SSSI 登記冊詳情"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3 text-xs">
            {/* Lazy-loaded PlanD Official Boundary Map */}
            {selectedSssi.hasBoundaryMap && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleToggleSssiBoundaryMap}
                  disabled={loadingSssiMap}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-violet-800 transition-colors hover:bg-violet-500/20 disabled:opacity-60 dark:text-violet-300"
                >
                  {loadingSssiMap ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在按需解密規劃署邊界圖…
                    </>
                  ) : (
                    <>
                      <ImageIcon className="h-3.5 w-3.5" />
                      {showInlineSssiMap ? '收合規劃署官方邊界圖' : '查看規劃署官方邊界圖（按需載入）'}
                    </>
                  )}
                </button>
                {sssiMapError && (
                  <p className="text-[11px] text-[var(--danger)]">{sssiMapError}</p>
                )}
                {showInlineSssiMap && sssiMapsByCode?.[selectedSssi.code] && (
                  <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedSssiMap({
                          title: `SSSI #${selectedSssi.code} ${selectedSssi.zhName} — 規劃署官方邊界圖`,
                          image: sssiMapsByCode[selectedSssi.code],
                        })
                      }
                      className="block w-full text-left"
                      aria-label="放大檢視規劃署官方邊界圖"
                    >
                      <img
                        src={sssiMapsByCode[selectedSssi.code].dataUri}
                        alt={`SSSI #${selectedSssi.code} ${selectedSssi.zhName} 規劃署官方邊界圖`}
                        className="max-h-72 w-full object-contain"
                      />
                    </button>
                    <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-600">
                      <span>點擊圖片可放大檢視界線</span>
                      <span className="truncate font-mono-sci">
                        {selectedSssi.sourceFilename}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Official Register Summary */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-2">
              <p className="font-semibold text-[var(--text-primary)]">
                {selectedSssi.summaryZh}
              </p>
              <p className="leading-relaxed text-[var(--text-secondary)]">
                {selectedSssi.summaryEn}
              </p>
            </div>

            {selectedSssi.ecologicalFeaturesEn.length > 0 && (
              <div className="space-y-1.5">
                {selectedSssi.ecologicalFeaturesEn.map((feat, idx) => (
                  <p
                    key={idx}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-2.5 leading-relaxed text-[11px] text-[var(--text-secondary)]"
                  >
                    {feat}
                  </p>
                ))}
              </div>
            )}

            {/* Cross-linked Curated EcoSpots */}
            {selectedSssi.linkedEcoSpotIds.length > 0 && (
              <div>
                <h4 className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  關聯精選生態景點
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedSssi.linkedEcoSpotIds.map((spotId) => {
                    const sp = spots.find((x) => x.id === spotId);
                    if (!sp) return null;
                    return (
                      <button
                        key={spotId}
                        type="button"
                        onClick={() => {
                          setSelectedSssi(null);
                          onSelectSpot(sp.id);
                          mapRef.current?.flyTo(sp.coordinates, 14, {
                            duration: 0.5,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:opacity-90"
                      >
                        <MapPin className="h-3 w-3" /> {sp.zhName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mentioned Species Bidirectional Links */}
            {selectedSssi.mentionedSpecies.length > 0 && (
              <div>
                <h4 className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                  登記冊提及物種（{selectedSssi.mentionedSpecies.length} 種，點擊查看檔案）
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedSssi.mentionedSpecies.map((m) => (
                    <button
                      key={m.k}
                      type="button"
                      onClick={() => handleOpenSssiMentionedSpecies(m.s)}
                      className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-left text-[11px] text-emerald-900 transition-colors hover:bg-emerald-500/20 dark:text-emerald-200"
                    >
                      <span className="font-semibold">{m.z || m.s}</span>
                      {m.z && (
                        <span className="ml-1 font-mono-sci text-[10px] italic opacity-80">
                          {m.s}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-muted)] space-y-0.5">
              <p>資料出處：香港規劃署《具特殊科學價值地點登記冊》（{selectedSssi.sourceFilename}）</p>
              <p>座標出處：{selectedSssi.coordSource}</p>
            </div>
          </div>
        </article>
      )}

      {/* Fullscreen Zoomed PlanD Boundary Map Lightbox (iOS touch-safe close) */}
      {zoomedSssiMap && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedSssiMap.title}
          onClick={() => setZoomedSssiMap(null)}
          className="fixed inset-0 z-[1200] flex flex-col items-center justify-center bg-black/85 p-3 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5 text-xs font-bold text-slate-900">
              <span className="truncate">{zoomedSssiMap.title}</span>
              <button
                type="button"
                onClick={() => setZoomedSssiMap(null)}
                aria-label="關閉邊界圖預覽"
                className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-2">
              <img
                src={zoomedSssiMap.image.dataUri}
                alt={zoomedSssiMap.title}
                className="mx-auto max-w-full rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* eBird Hotspot Detail Bottom Sheet / Right Floating Card (Unlocked Mode only) */}
      {isUnlocked && selectedEBirdHotspot && !selectedSpot && (
        <article
          aria-label={`${selectedEBirdHotspot.locName} eBird 熱點詳情`}
          className="absolute inset-x-0 bottom-0 z-[445] flex max-h-[66dvh] flex-col overflow-hidden rounded-t-2xl border-t border-sky-500/40 bg-[var(--bg-surface)]/98 shadow-2xl backdrop-blur-md pb-[env(safe-area-inset-bottom)] lg:inset-x-auto lg:bottom-4 lg:right-3 lg:top-16 lg:max-h-none lg:w-[400px] lg:rounded-2xl lg:border"
        >
          <div className="flex justify-center pt-2 lg:hidden">
            <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
          </div>

          <header className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                  <Bird className="h-3 w-3" /> eBird 官方觀鳥熱點
                </span>
                <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                  {selectedEBirdHotspot.locId}
                </span>
              </div>
              <h3 className="mt-1 font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                {selectedEBirdHotspot.locName}
              </h3>
              <p className="mt-0.5 font-mono-sci text-[11px] text-[var(--text-muted)]">
                {formatCoordinates([
                  selectedEBirdHotspot.lat,
                  selectedEBirdHotspot.lng,
                ])}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedEBirdHotspot(null)}
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] shrink-0"
              aria-label="關閉 eBird 熱點詳情"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-center">
                <p className="text-[10px] text-[var(--text-muted)]">歷來鳥種數</p>
                <p className="mt-0.5 font-mono-sci text-base font-bold text-sky-700 dark:text-sky-300">
                  {selectedEBirdHotspot.numSpeciesAllTime.toLocaleString()}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-center">
                <p className="text-[10px] text-[var(--text-muted)]">總清單數</p>
                <p className="mt-0.5 font-mono-sci text-base font-bold text-[var(--text-primary)]">
                  {selectedEBirdHotspot.numChecklistsAllTime.toLocaleString()}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-center">
                <p className="text-[10px] text-[var(--text-muted)]">最新紀錄</p>
                <p className="mt-1 font-mono-sci text-[11px] font-semibold text-[var(--text-primary)]">
                  {selectedEBirdHotspot.latestObsDt
                    ? selectedEBirdHotspot.latestObsDt.slice(0, 10)
                    : '—'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <a
                href={`https://ebird.org/hotspot/${selectedEBirdHotspot.locId}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                前往 eBird 熱點專頁 <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <a
                href={`https://ebird.org/barchart?r=${selectedEBirdHotspot.locId}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
              >
                季節表 <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div>
              <h4 className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                此熱點近 {ebirdBundle?.recentWindowDays ?? 14} 日目擊鳥種（
                {selectedEBirdHotspotSightings.length} 種）
              </h4>
              {selectedEBirdHotspotSightings.length > 0 ? (
                <div className="space-y-1.5">
                  {selectedEBirdHotspotSightings.slice(0, 20).map((s) => (
                    <button
                      key={`${s.speciesCode}-${s.subId}`}
                      type="button"
                      onClick={() => handleOpenEBirdSightingSpecies(s)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-left transition-colors hover:border-sky-500 hover:bg-sky-500/5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-[var(--text-primary)]">
                            {s.comNameZh || s.comNameEn || s.sciName}
                          </span>
                          {s.isNotable && (
                            <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 dark:text-amber-300">
                              罕鳥 Notable
                            </span>
                          )}
                        </div>
                        <p className="truncate font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                          {s.sciName}
                        </p>
                      </div>
                      <div className="shrink-0 text-right font-mono-sci text-[10px] text-[var(--text-muted)]">
                        <div>{s.obsDt.slice(5, 10)}</div>
                        {s.howMany != null && <div>×{s.howMany}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-3 text-center text-[11px] text-[var(--text-muted)]">
                  近 14 日快照中此熱點未有最新單筆紀錄，可點擊上方前往 eBird 熱點專頁查閱完整歷來清單。
                </p>
              )}
            </div>

            <p className="border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-muted)]">
              資料出處：eBird (Cornell Lab of Ornithology) · 香港區域快照（
              {ebirdBundle?.generatedAt.slice(0, 10)}）
            </p>
          </div>
        </article>
      )}

      {/* Add / Edit Custom Eco-Spot Floating Modal */}
      {isAddSpotOpen && (
        <div
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingCustomId ? '編輯自訂生態景點' : '新增自訂生態景點'}
        >
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <h3 className="flex items-center gap-1.5 font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                <MapPin className="h-4 w-4 text-amber-500" />
                {editingCustomId ? '編輯自訂生態景點' : '新增自訂生態景點'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddSpotOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
                aria-label="關閉新增景點視窗"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomSpotSubmit} className="mt-3 space-y-3 text-xs">
              <div>
                <label htmlFor="custom-spot-zh" className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  景點名稱（必填）
                </label>
                <input
                  id="custom-spot-zh"
                  type="text"
                  required
                  value={spotZhName}
                  onChange={(e) => setSpotZhName(e.target.value)}
                  placeholder="例如：西貢企嶺下紅樹林"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="custom-spot-region" className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    區域
                  </label>
                  <select
                    id="custom-spot-region"
                    value={spotRegion}
                    onChange={(e) => setSpotRegion(e.target.value as HKRegion)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
                  >
                    {(Object.keys(REGION_META) as HKRegion[]).map((r) => (
                      <option key={r} value={r}>
                        {REGION_META[r].zh}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="custom-spot-habitat" className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    主要生境
                  </label>
                  <select
                    id="custom-spot-habitat"
                    value={spotHabitat}
                    onChange={(e) => setSpotHabitat(e.target.value as HabitatType)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
                  >
                    {(Object.keys(HABITAT_META) as HabitatType[]).map((h) => (
                      <option key={h} value={h}>
                        {HABITAT_META[h].zh}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="custom-spot-district" className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    分區（選填）
                  </label>
                  <input
                    id="custom-spot-district"
                    type="text"
                    value={spotDistrict}
                    onChange={(e) => setSpotDistrict(e.target.value)}
                    placeholder="例如：西貢區"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="custom-spot-en" className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    英文名（選填）
                  </label>
                  <input
                    id="custom-spot-en"
                    type="text"
                    value={spotEnName}
                    onChange={(e) => setSpotEnName(e.target.value)}
                    placeholder="Kei Ling Ha"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    WGS84 座標
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddSpotOpen(false);
                        setIsPickingCoords(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                    >
                      <Crosshair className="h-3 w-3" /> 點地圖選點
                    </button>
                    {userCoords && (
                      <button
                        type="button"
                        onClick={() => {
                          setSpotLat(userCoords[0].toFixed(5));
                          setSpotLng(userCoords[1].toFixed(5));
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--accent-primary)]"
                      >
                        <Navigation className="h-3 w-3" /> 用目前位置
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    aria-label="緯度"
                    value={spotLat}
                    onChange={(e) => setSpotLat(e.target.value)}
                    placeholder="緯度 Lat"
                    className="min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-sci text-[var(--text-primary)]"
                  />
                  <input
                    type="number"
                    step="any"
                    aria-label="經度"
                    value={spotLng}
                    onChange={(e) => setSpotLng(e.target.value)}
                    placeholder="經度 Lng"
                    className="min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-sci text-[var(--text-primary)]"
                  />
                </div>
              </div>

              {/* Best Observation Months Picker (1-12) */}
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    合適觀賞月份（已選 {spotBestMonths.length} 個月）
                  </span>
                  <div className="flex flex-wrap items-center gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        setSpotBestMonths([
                          1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
                        ])
                      }
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    >
                      全年
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpotBestMonths([4, 5, 6, 7, 8, 9])}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    >
                      春夏(4-9)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpotBestMonths([1, 2, 3, 10, 11, 12])}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                    >
                      秋冬(10-3)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpotBestMonths([])}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
                    >
                      清空
                    </button>
                  </div>
                </div>
                <div
                  role="group"
                  aria-label="選擇合適觀賞月份"
                  className="grid grid-cols-6 gap-1.5"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
                    const active = spotBestMonths.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setSpotBestMonths((prev) =>
                            prev.includes(m)
                              ? prev.filter((x) => x !== m)
                              : [...prev, m].sort((a, b) => a - b)
                          )
                        }
                        className={`rounded-md border py-1 text-center text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                        }`}
                      >
                        {m}月
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="custom-spot-access" className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  交通／路線備註
                </label>
                <input
                  id="custom-spot-access"
                  type="text"
                  value={spotAccess}
                  onChange={(e) => setSpotAccess(e.target.value)}
                  placeholder="例如：乘 99 號巴士落車步行 10 分鐘"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label htmlFor="custom-spot-notes" className="mb-1 block font-semibold text-[var(--text-secondary)]">
                  地點簡介／環境備註
                </label>
                <textarea
                  id="custom-spot-notes"
                  rows={2}
                  value={spotNotes}
                  onChange={(e) => setSpotNotes(e.target.value)}
                  placeholder="記低生境特色、潮汐或注意事項…"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </div>

              {spotFormError && (
                <p className="rounded-md bg-[var(--danger-soft)] px-2.5 py-1.5 text-[var(--danger)]">
                  {spotFormError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsAddSpotOpen(false)}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent-primary)] px-4 py-1.5 font-semibold text-white hover:bg-[var(--accent-primary-hover)] dark:text-[#0c1210]"
                >
                  {editingCustomId ? '儲存更新' : '加入地圖'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
