export const CLASS_NAMES = ["pothole"] as const;
export type ClassName = (typeof CLASS_NAMES)[number];

export interface Detection {
  /** box in original image pixels */
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  cls: ClassName;
}

export interface Letterbox {
  size: number;
  scale: number;
  padX: number;
  padY: number;
}
