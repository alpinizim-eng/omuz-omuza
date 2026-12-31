import { CHASE_SPEED_MAX } from '../../src/sim/constants';
import { PIECES, choosePieces, type PieceData } from '../../src/sim/modes/endless';

/**
 * Geçilebilirliği kayıtla kanıtlanan etaplar. Her parça üç kez art arda, rendenin en yüksek
 * hızında çözülür: tek seferlik avans yetmez, parça o hızda sürdürülebilir olmalıdır. Rastgele
 * etaplar da parçaların karışık sırayla birleşince çalıştığını gösterir.
 */
export interface StageCase {
  id: string;
  pieces: readonly PieceData[];
  speed: number;
}

const MIXED_SEEDS = [11, 22, 33, 44];

export const STAGE_CASES: readonly StageCase[] = [
  ...PIECES.map((piece) => ({
    id: piece.id,
    pieces: [piece, piece, piece],
    speed: CHASE_SPEED_MAX,
  })),
  ...MIXED_SEEDS.map((seed) => ({
    id: `karisik-${seed}`,
    pieces: choosePieces(seed, 10),
    speed: CHASE_SPEED_MAX,
  })),
];
