import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";

const modules = {
  toolbar: [
    [{ header: [1, 2, 3, 4, 5, 6, false] }],
    [{ font: [] }],
    [{ size: ["small", false, "large", "huge"] }],
    ["bold", "italic", "underline", "strike"],
    [{ color: [] }, { background: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ indent: "-1" }, { indent: "+1" }],
    [{ align: [] }],
    ["blockquote", "code-block"],
    ["link", "image"],
    ["clean"],
  ],
};

// Listy (e-mail, 2.12.2026): bez wyboru kroju — poczta pokazuje jeden krój listów (Georgia), a edytor wygląda tak samo
// jak list w skrzynce. Rozmiar, kolor, wyrównanie, wcięcia i listy serwer zamienia na style w linii (quillToEmail).
const emailModules = {
  toolbar: [
    [{ header: [2, 3, false] }],
    [{ size: ["small", false, "large", "huge"] }],
    ["bold", "italic", "underline"],
    [{ color: [] }],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ indent: "-1" }, { indent: "+1" }],
    [{ align: [] }],
    ["blockquote"],
    ["link", "image"],
    ["clean"],
  ],
};

const formats = [
  "header", "font", "size", "bold", "italic", "underline", "strike",
  "color", "background", "list", "bullet", "indent", "align",
  "blockquote", "code-block", "link", "image", "clean",
];

export default function RichTextEditor({ value, onChange, placeholder = "Pisz...", email = false }) {
  return (
    <div className={`rich-admin${email ? " rich-email" : ""}`}>
      <ReactQuill
        theme="snow"
        value={value || ""}
        onChange={onChange}
        modules={email ? emailModules : modules}
        formats={formats}
        placeholder={placeholder}
      />
    </div>
  );
}
