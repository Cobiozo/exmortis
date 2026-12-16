import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Palette, Image, Blend, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRoomT as useTranslation } from "@/hooks/useRoomT";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface BackgroundSettings {
  type: "color" | "gradient" | "image" | null;
  value: string | null;
}

interface BackgroundPickerProps {
  value: BackgroundSettings;
  onChange: (settings: BackgroundSettings) => void;
  roomId: string;
}

const PRESET_COLORS = [
  "#1a1a2e", "#16213e", "#0f3460", "#1b1b2f",
  "#2d2d44", "#3a3a5c", "#252836", "#1e1e30",
  "#0d1117", "#161b22", "#21262d", "#2b3137",
  "#2c3e50", "#34495e", "#1abc9c", "#2ecc71",
  "#3498db", "#9b59b6", "#e74c3c", "#e67e22",
  "#f1c40f", "#ecf0f1", "#95a5a6", "#7f8c8d",
];

const PRESET_GRADIENTS = [
  "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
  "linear-gradient(135deg, #0f3460 0%, #533483 100%)",
  "linear-gradient(135deg, #1b1b2f 0%, #2d2d44 100%)",
  "linear-gradient(135deg, #0d1117 0%, #161b22 50%, #21262d 100%)",
  "linear-gradient(135deg, #1e3a5f 0%, #1a1a2e 100%)",
  "linear-gradient(180deg, #0c0c1d 0%, #1a1a3e 50%, #2a1a3e 100%)",
  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
  "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
  "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)",
];

export const BackgroundPicker = ({ value, onChange, roomId }: BackgroundPickerProps) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<"color" | "gradient" | "image">(value.type || "color");
  const [isUploading, setIsUploading] = useState(false);
  const [customGrad1, setCustomGrad1] = useState("#1a1a2e");
  const [customGrad2, setCustomGrad2] = useState("#533483");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleColorSelect = (color: string) => {
    onChange({ type: "color", value: color });
  };

  const handleGradientSelect = (gradient: string) => {
    onChange({ type: "gradient", value: gradient });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error(t("videoRoom.bgImageTypeError", "Dozwolone tylko obrazy (JPG, PNG)"));
      return;
    }

    setIsUploading(true);
    try {
      const fileName = `${roomId}/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from("room-backgrounds")
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("room-backgrounds")
        .getPublicUrl(fileName);

      onChange({ type: "image", value: urlData.publicUrl });
      toast.success(t("videoRoom.bgImageUploaded", "Tło zostało przesłane"));
    } catch (err) {
      console.error("Upload error:", err);
      toast.error(t("videoRoom.bgImageUploadFailed", "Błąd przesyłania tła"));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleClear = () => {
    onChange({ type: null, value: null });
  };

  const customGradientValue = `linear-gradient(135deg, ${customGrad1} 0%, ${customGrad2} 100%)`;

  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">
        {t("videoRoom.roomBackground", "Tło pokoju")}
      </Label>

      {/* Tab buttons */}
      <div className="flex gap-1">
        <Button
          type="button"
          variant={activeTab === "color" ? "default" : "outline"}
          size="sm"
          className="gap-1.5 flex-1"
          onClick={() => setActiveTab("color")}
        >
          <Palette className="w-3.5 h-3.5" />
          <span className="text-xs">{t("videoRoom.bgColor", "Kolor")}</span>
        </Button>
        <Button
          type="button"
          variant={activeTab === "gradient" ? "default" : "outline"}
          size="sm"
          className="gap-1.5 flex-1"
          onClick={() => setActiveTab("gradient")}
        >
          <Blend className="w-3.5 h-3.5" />
          <span className="text-xs">{t("videoRoom.bgGradient", "Gradient")}</span>
        </Button>
        <Button
          type="button"
          variant={activeTab === "image" ? "default" : "outline"}
          size="sm"
          className="gap-1.5 flex-1"
          onClick={() => setActiveTab("image")}
        >
          <Image className="w-3.5 h-3.5" />
          <span className="text-xs">{t("videoRoom.bgImage", "Grafika")}</span>
        </Button>
      </div>

      {/* Color picker */}
      {activeTab === "color" && (
        <div className="space-y-2">
          <div className="grid grid-cols-6 gap-1.5">
            {PRESET_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => handleColorSelect(color)}
                className={cn(
                  "w-8 h-8 rounded-md border-2 transition-all mx-auto",
                  value.type === "color" && value.value === color
                    ? "border-primary ring-2 ring-primary/30 scale-110"
                    : "border-border hover:border-primary/50"
                )}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
          <Label className="text-xs text-muted-foreground">
            {t("videoRoom.customColor", "Własny kolor")}
          </Label>
          <div className="flex gap-2 items-center">
            <Input
              type="color"
              value={value.type === "color" && value.value ? value.value : "#1a1a2e"}
              onChange={(e) => handleColorSelect(e.target.value)}
              className="w-12 h-10 p-0.5 cursor-pointer rounded-md"
            />
            <Input
              type="text"
              value={value.type === "color" && value.value ? value.value : ""}
              onChange={(e) => handleColorSelect(e.target.value)}
              placeholder="#1a1a2e"
              className="flex-1 h-8 text-xs"
            />
          </div>
        </div>
      )}

      {/* Gradient picker */}
      {activeTab === "gradient" && (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-1.5">
            {PRESET_GRADIENTS.map((gradient) => (
              <button
                key={gradient}
                type="button"
                onClick={() => handleGradientSelect(gradient)}
                className={cn(
                  "w-full aspect-[2/1] rounded-md border-2 transition-all",
                  value.type === "gradient" && value.value === gradient
                    ? "border-primary ring-2 ring-primary/30 scale-105"
                    : "border-border hover:border-primary/50"
                )}
                style={{ background: gradient }}
              />
            ))}
          </div>
          <Label className="text-xs text-muted-foreground mt-2">
            {t("videoRoom.customGradient", "Własny gradient")}
          </Label>
          <div className="flex gap-2 items-center">
            <Input
              type="color"
              value={customGrad1}
              onChange={(e) => setCustomGrad1(e.target.value)}
              className="w-10 h-8 p-0.5 cursor-pointer"
            />
            <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
            <Input
              type="color"
              value={customGrad2}
              onChange={(e) => setCustomGrad2(e.target.value)}
              className="w-10 h-8 p-0.5 cursor-pointer"
            />
          </div>
          <button
            type="button"
            onClick={() => handleGradientSelect(customGradientValue)}
            className={cn(
              "w-full h-8 rounded-md border-2 transition-all text-xs text-white font-medium",
              value.type === "gradient" && value.value === customGradientValue
                ? "border-primary ring-2 ring-primary/30"
                : "border-border hover:border-primary/50"
            )}
            style={{ background: customGradientValue }}
          >
            {t("videoRoom.useGradient", "Użyj tego gradientu")}
          </button>
        </div>
      )}

      {/* Image upload */}
      {activeTab === "image" && (
        <div className="space-y-2">
          {value.type === "image" && value.value && (
            <div className="relative rounded-lg overflow-hidden aspect-video border">
              <img
                src={value.value}
                alt="Background preview"
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 gap-1.5"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Image className="w-3.5 h-3.5" />
              )}
              <span className="text-xs">
                {isUploading
                  ? t("videoRoom.uploading", "Przesyłanie...")
                  : t("videoRoom.bgChooseImage", "Wybierz obraz")}
              </span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageUpload}
              className="hidden"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("videoRoom.bgImageHint", "JPG, PNG lub WebP")}
          </p>
        </div>
      )}

      {/* Clear button */}
      {value.type && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full text-xs"
          onClick={handleClear}
        >
          {t("videoRoom.bgClear", "Usuń tło")}
        </Button>
      )}
    </div>
  );
};
