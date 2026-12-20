import { normAt } from '@/data/mobility-score';
import { METHOD_UNITS, TEST_STEPS } from '@/data/mobility-tests';
import type { Measurement } from '@/db/mobility-tests';

/**
 * A result for every test step, a standard deviation better than average, except the tests in
 * `weak`, which are two worse: so the weak tests are their areas' weakest movement, and those
 * areas score lowest.
 */
export function testResults(weak: readonly string[] = []): Measurement[] {
  return TEST_STEPS.map(({ test, side }) => {
    const { mean, sd } = normAt(test.norm, { sex: null, age: null });
    return {
      exerciseId: test.id,
      side,
      value: Math.round(mean + (weak.includes(test.id) ? -2 : 1) * sd),
      unit: METHOD_UNITS[test.method.kind],
    };
  });
}
