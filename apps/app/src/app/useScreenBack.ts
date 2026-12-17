import { useBackHandler } from '../platform/backButton';
import { backOf, type Screen } from './screens';

/**
 * 폰 뒤로 가기를 화면 표(backOf)대로 처리하고, 화면 안 "뒤로" 버튼이 쓸 같은 동작(goBack)을 돌려준다.
 * 홈은 처리하지 않아 앱 기본 동작(뒤로 보냄)으로 넘긴다. 처리기 자리는 처음 등록한 순서로 고정되니 App 안에서 부른다.
 */
export function useScreenBack(screen: Screen, setScreen: (s: Screen) => void): () => void {
  const goBack = () => {
    const to = backOf(screen);
    if (typeof to !== 'string') setScreen(to);
  };
  useBackHandler(() => {
    if (backOf(screen) === 'exit') return false;
    goBack();
    return true;
  });
  return goBack;
}
