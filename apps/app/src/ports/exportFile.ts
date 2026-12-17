export interface ExportFile {
  /** 저장하고, 저장 위치를 한국어로 설명해 돌려준다 */
  save(name: string, text: string): Promise<string>;
}
