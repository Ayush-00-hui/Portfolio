import modelData from './anticheatModel.json';

interface LgbmLeaf {
  leaf_value: number;
  leaf_count?: number;
}

interface LgbmSplit {
  split_index: number;
  split_feature: number;
  threshold: number;
  default_left: boolean;
  left_child: LgbmNode;
  right_child: LgbmNode;
}

type LgbmNode = LgbmLeaf | LgbmSplit;

export interface TreeStep {
  depth: number;
  featureName: string;
  featureVal: number;
  threshold: number;
  branch: 'LEFT (<=)' | 'RIGHT (>)';
}

export interface TreeInspectionResult {
  prob: number;
  totalMargin: number;
  treeCount: number;
  tree0Path: TreeStep[];
  tree0Leaf: number;
}

function isSplit(n: LgbmNode): n is LgbmSplit {
  return 'split_feature' in n;
}

export function evaluateWithTree0Trace(features: number[]): TreeInspectionResult {
  const names = modelData.featureNames as string[];
  const trees = modelData.trees as Array<{ structure: LgbmNode }>;

  const tree0Path: TreeStep[] = [];
  let cur: LgbmNode = trees[0].structure;
  let depth = 0;
  while (isSplit(cur)) {
    const val = features[cur.split_feature] ?? 0;
    const goLeft = Number.isNaN(val) ? cur.default_left : val <= cur.threshold;
    tree0Path.push({
      depth,
      featureName: names[cur.split_feature] || `f${cur.split_feature}`,
      featureVal: val,
      threshold: cur.threshold,
      branch: goLeft ? 'LEFT (<=)' : 'RIGHT (>)',
    });
    cur = goLeft ? cur.left_child : cur.right_child;
    depth++;
  }
  const tree0Leaf = cur.leaf_value;

  let totalMargin = 0;
  for (const t of trees) {
    let node: LgbmNode = t.structure;
    while (isSplit(node)) {
      const val = features[node.split_feature] ?? 0;
      const goLeft = Number.isNaN(val) ? node.default_left : val <= node.threshold;
      node = goLeft ? node.left_child : node.right_child;
    }
    totalMargin += node.leaf_value;
  }

  return {
    prob: 1 / (1 + Math.exp(-totalMargin)),
    totalMargin,
    treeCount: trees.length,
    tree0Path,
    tree0Leaf,
  };
}

export function buildTreePathSvg(res: TreeInspectionResult): string {
  const w = 640;
  const h = Math.max(150, (res.tree0Path.length + 1) * 44 + 28);
  const nodesHtml: string[] = [];

  res.tree0Path.forEach((step, idx) => {
    const y = 24 + idx * 44;
    const nextY = 24 + (idx + 1) * 44;
    const cx = w * 0.5;
    const isLeft = step.branch.startsWith('LEFT');
    const dirLabel = isLeft ? `val ${step.featureVal.toFixed(2)} <= ${step.threshold.toFixed(2)}` : `val ${step.featureVal.toFixed(2)} > ${step.threshold.toFixed(2)}`;
    nodesHtml.push(
      `<line x1="${cx}" y1="${y + 14}" x2="${cx}" y2="${nextY - 12}" stroke="#B49A76" stroke-width="1.6" />`,
      `<text x="${cx + 12}" y="${(y + nextY) * 0.5 + 3}" fill="#B49A76" font-family="monospace" font-size="10">${dirLabel}</text>`,
      `<rect x="${cx - 145}" y="${y - 12}" width="290" height="26" rx="3" fill="#17191C" stroke="#B49A76" stroke-width="1.2" />`,
      `<text x="${cx}" y="${y + 5}" text-anchor="middle" fill="#E9E6DF" font-family="monospace" font-size="11">Node #${idx}: ${step.featureName}</text>`
    );
  });

  const leafY = 24 + res.tree0Path.length * 44;
  const leafColor = res.tree0Leaf >= 0 ? '#f87171' : '#4ade80';
  nodesHtml.push(
    `<rect x="${w * 0.5 - 155}" y="${leafY - 12}" width="310" height="28" rx="4" fill="#0B0D10" stroke="${leafColor}" stroke-width="1.5" />`,
    `<text x="${w * 0.5}" y="${leafY + 6}" text-anchor="middle" fill="${leafColor}" font-family="monospace" font-size="11.5">Tree #0 Leaf Margin: ${res.tree0Leaf >= 0 ? '+' : ''}${res.tree0Leaf.toFixed(4)}</text>`
  );

  return `<svg viewBox="0 0 ${w} ${h}" class="tree-path-svg" role="img" aria-label="LightGBM Tree 0 live decision trace">${nodesHtml.join('')}</svg>`;
}
