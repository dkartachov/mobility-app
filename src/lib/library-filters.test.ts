import type { Exercise } from '@/data/exercises';

import {
  filterLibrary,
  hasLibraryFilters,
  moreFilterCount,
  NO_LIBRARY_FILTERS,
  toggleLibraryFilter,
  trainingFirst,
} from './library-filters';

function exercise(id: string, fields: Partial<Exercise>): Exercise {
  return { id, name: id, stimulus: '', areas: [], position: 'standing', instructions: [], active: false, ...fields } as Exercise;
}

const standing = exercise('standing', { position: 'standing', areas: ['hips'], trains: ['hip-internal-rotation'] });
const seatedBand = exercise('seated band', {
  position: 'seated',
  equipment: ['band'],
  active: true,
  areas: ['hamstrings', 'hips'],
  trains: ['hip-external-rotation'],
});
const eitherWall = exercise('either wall', { position: 'either', equipment: ['wall'], areas: ['ankles'] });
const ALL = [standing, seatedBand, eitherWall];

describe('filterLibrary', () => {
  it('shows everything with nothing selected', () => {
    expect(filterLibrary(ALL, NO_LIBRARY_FILTERS)).toEqual(ALL);
  });

  it('lets exercises done either way match any position', () => {
    expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, positions: ['seated'] })).toEqual([seatedBand, eitherWall]);
  });

  it('matches any selected equipment the exercise uses', () => {
    expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, equipment: ['band', 'wall'] })).toEqual([seatedBand, eitherWall]);
  });

  it('needs a match in every group with a selection', () => {
    expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, positions: ['seated'], types: ['passive'] })).toEqual([
      eitherWall,
    ]);
  });

  describe('by area', () => {
    it('shows exercises that stretch any selected area', () => {
      expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, areas: ['hips'] })).toEqual([standing, seatedBand]);
      expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, areas: ['hamstrings', 'ankles'] })).toEqual([
        seatedBand,
        eitherWall,
      ]);
    });

    it('combines with the other filters', () => {
      expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, areas: ['hips'], positions: ['standing'] })).toEqual([
        standing,
      ]);
    });

    it('counts as a filter, but not as one of those behind the filters button', () => {
      const filters = { ...NO_LIBRARY_FILTERS, areas: ['hips' as const] };
      expect(hasLibraryFilters(filters)).toBe(true);
      expect(moreFilterCount(filters)).toBe(0);
      expect(moreFilterCount({ ...filters, positions: ['seated'], ratings: ['like'] })).toBe(2);
    });
  });

  describe('by rating', () => {
    const ratings = { standing: 'like', 'seated band': 'dislike' } as const;

    it('shows only liked exercises', () => {
      expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, ratings: ['like'] }, ratings)).toEqual([standing]);
    });

    it('shows only disliked exercises', () => {
      expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, ratings: ['dislike'] }, ratings)).toEqual([seatedBand]);
    });

    it('shows liked and disliked exercises, but not unrated ones, with both selected', () => {
      expect(filterLibrary(ALL, { ...NO_LIBRARY_FILTERS, ratings: ['like', 'dislike'] }, ratings)).toEqual([
        standing,
        seatedBand,
      ]);
    });

    it('counts as a filter', () => {
      expect(hasLibraryFilters({ ...NO_LIBRARY_FILTERS, ratings: ['like'] })).toBe(true);
    });
  });
});

describe('toggleLibraryFilter', () => {
  it('selects, then unselects, leaving the other groups alone', () => {
    const selected = toggleLibraryFilter(NO_LIBRARY_FILTERS, 'types', 'active');
    expect(selected).toEqual({ ...NO_LIBRARY_FILTERS, types: ['active'] });
    expect(hasLibraryFilters(selected)).toBe(true);

    const unselected = toggleLibraryFilter(selected, 'types', 'active');
    expect(unselected).toEqual(NO_LIBRARY_FILTERS);
    expect(hasLibraryFilters(unselected)).toBe(false);
  });
});

describe('trainingFirst', () => {
  it('puts exercises that train the given tests first, keeping the order otherwise', () => {
    expect(trainingFirst(ALL, ['hip-external-rotation'])).toEqual([seatedBand, standing, eitherWall]);
  });

  it('leaves the order alone without tests', () => {
    expect(trainingFirst(ALL, [])).toEqual(ALL);
  });
});
