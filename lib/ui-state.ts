export interface UiState {
  tab: string;
  q: string;
  filter: string;
  sourceFilter: string;
  openPaths: string[];
}

const KEY = "kbase:ui-state";

/** 读取持久化的界面状态；损坏/缺失时回退空对象 */
export function loadUiState(): Partial<UiState> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Partial<UiState>) : {};
  } catch {
    return {};
  }
}

/** 合并更新（各组件只写自己关心的字段，互不覆盖） */
export function updateUiState(patch: Partial<UiState>): void {
  try {
    const cur = loadUiState();
    localStorage.setItem(KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {
    /* 存储不可用（隐私模式等）忽略 */
  }
}
