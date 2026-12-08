declare const Spicetify: any;

interface Window {
  __crateDispose?: () => void;
  __crateVersion?: string;
  showDirectoryPicker?: (options?: any) => Promise<any>;
}
