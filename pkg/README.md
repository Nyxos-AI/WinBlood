# Blood packages for Windows

| Area | Packages |
| --- | --- |
| Windows APIs | [win](win/), [winrt](winrt/) |
| Windows and controls | [pane](pane/), [fluent](fluent/) |
| Images and text | [image](image/), [markup](markup/), [ocr](ocr/), [codes](codes/) |
| Audio and video | [media](media/), [record](record/), [trim](trim/) |
| Files and networking | [index](index/), [web](web/) |

To use a package elsewhere, copy it and the dependencies listed in each `package.blood`.

For example, copy `pkg/pane` and `pkg/win` to your workspace. Add `"pkg/*"` to its members and declare `pane` in your app’s `package.blood`.

```blood
Package {
    name: "demo"
    entry: "demo.main"
    ffi: Ffi {}
    deps: [Dep { name: "pane", allow_ffi: true }]
}
```

Run `blood check` and `blood test pane` from your workspace root.
