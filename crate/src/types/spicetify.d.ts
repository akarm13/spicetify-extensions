declare const Spicetify: any;

interface Window {
  __crateDispose?: () => void;
  __crateVersion?: string;
  __crateSource?: 'local' | 'remote';
  showDirectoryPicker?: (options?: any) => Promise<any>;
}
