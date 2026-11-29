declare const Spicetify: any;

interface Window {
  __crateDispose?: () => void;
  showDirectoryPicker?: (options?: any) => Promise<any>;
}
