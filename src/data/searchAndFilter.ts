import type {
  ActivityPeriod,
  EcoSpot,
  HKRegion,
  HabitatType,
  IUCNStatus,
  Species,
  TaxonGroup,
} from '../types/biodiversity';

export interface SpeciesFilterCriteria {
  query: string;
  taxonGroup: TaxonGroup | 'all';
  habitat: HabitatType | 'all';
  iucn: IUCNStatus | 'all';
  protectedCap170Only: boolean;
  protectedCap586Only: boolean;
  month: number | 'all';
  activity: ActivityPeriod | 'all';
  spotId: string | 'all';
}

export const DEFAULT_SPECIES_FILTER: SpeciesFilterCriteria = {
  query: '',
  taxonGroup: 'all',
  habitat: 'all',
  iucn: 'all',
  protectedCap170Only: false,
  protectedCap586Only: false,
  month: 'all',
  activity: 'all',
  spotId: 'all',
};

export function filterSpecies(
  speciesList: Species[],
  criteria: SpeciesFilterCriteria
): Species[] {
  const q = criteria.query.trim().toLowerCase();

  return speciesList.filter((sp) => {
    if (q) {
      const haystack = [
        sp.zhName,
        sp.enName,
        sp.scientificName,
        sp.familyZh,
        sp.familyEn,
        sp.localStatus,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (criteria.taxonGroup !== 'all' && sp.taxonGroup !== criteria.taxonGroup) {
      return false;
    }

    if (criteria.habitat !== 'all' && !sp.habitats.includes(criteria.habitat)) {
      return false;
    }

    if (criteria.iucn !== 'all' && sp.iucnStatus !== criteria.iucn) {
      return false;
    }

    if (
      criteria.protectedCap170Only &&
      !sp.hkProtection.some((p) => p.includes('第170章'))
    ) {
      return false;
    }

    if (
      criteria.protectedCap586Only &&
      !sp.hkProtection.some((p) => p.includes('第586章'))
    ) {
      return false;
    }

    if (criteria.month !== 'all' && !sp.activeMonths.includes(criteria.month)) {
      return false;
    }

    if (criteria.activity !== 'all') {
      if (criteria.activity === 'diurnal' && sp.activityPeriod !== 'diurnal' && sp.activityPeriod !== 'both') {
        return false;
      }
      if (criteria.activity === 'nocturnal' && sp.activityPeriod !== 'nocturnal' && sp.activityPeriod !== 'both') {
        return false;
      }
      if (criteria.activity === 'crepuscular' && sp.activityPeriod !== 'crepuscular') {
        return false;
      }
      if (criteria.activity === 'both' && sp.activityPeriod !== 'both') {
        return false;
      }
    }

    if (criteria.spotId !== 'all' && !sp.hotspotIds.includes(criteria.spotId)) {
      return false;
    }

    return true;
  });
}

export function filterEcoSpots(
  spots: EcoSpot[],
  options: {
    query?: string;
    region?: HKRegion | 'all';
    habitat?: HabitatType | 'all';
  }
): EcoSpot[] {
  const q = (options.query ?? '').trim().toLowerCase();
  return spots.filter((spot) => {
    if (q) {
      const text = [
        spot.zhName,
        spot.enName,
        spot.districtZh,
        spot.conservationDesignation,
        spot.ecologicalHighlights,
      ]
        .join(' ')
        .toLowerCase();
      if (!text.includes(q)) return false;
    }
    if (options.region && options.region !== 'all' && spot.region !== options.region) {
      return false;
    }
    if (
      options.habitat &&
      options.habitat !== 'all' &&
      !spot.habitats.includes(options.habitat)
    ) {
      return false;
    }
    return true;
  });
}
