# AI setup on a new checkout

Git includes the application, the farmer guidance library and metadata for the local models. The CPU model files are generated during setup. The Groq key is configured privately by whoever runs the API.

## Install local leaf screening

Use Python 3.12 in a virtual environment. From the repository root, run these commands after activating it.

```sh
python -m pip install -r apps/api/requirements.txt
python scripts/setup_ai.py local
python scripts/setup_ai.py check
```

On Windows you can use `.\.venv\Scripts\python.exe` in place of `python` if the environment is already created but needs activation. Setup requires internet access for the CPU packages and the first model download. No GPU or Hugging Face account is required. The installer checks the pinned source weight hashes and model output before generating the local bundles. It skips already working bundles. [PyTorch platform requirements](https://pytorch.org/get-started/locally/)

Start the API and website using the [project startup instructions](../README.md). In AgroDoctor, choose **Tomato** or **Potato** and select **Leaf** before uploading. The local classifier screens for its trained conditions and can abstain when the evidence is weak. In Farmer Chat, try “What do concentric rings on older tomato leaves suggest?” It can cite bundled guidance when it has a matching source. [Farmer Chat retrieval](farmer-chat-rag.md)

Docker users can run `docker compose up -d --build` from the repository root. The first image build installs and verifies the same CPU bundles inside the build, and Compose uses them directly. [Docker setup](docker.md)

## Enable cloud vision and generated Farmer Chat answers

Set `GROQ_API_KEY` in the private repository-root `.env` or in the hosted **API** service environment. Keep it out of Git, browser settings, and frontend `NEXT_PUBLIC_*` variables. People running their own copy can use their own key. Users visiting a shared deployment use its server-side configuration.

```sh
python scripts/setup_ai.py cloud
```

This command verifies that the credentials can list the configured vision and chat model IDs. If a model is unavailable in your project, update `GROQ_VISION_MODEL` or `GROQ_CHAT_MODEL` in the private environment to an available model with the required image or text support. Restart the API after changing these values. Test an actual photo and a Farmer Chat message for an end-to-end check. [Groq models](https://console.groq.com/docs/models), [Groq model list API](https://console.groq.com/docs/api-reference#models)

Automatic photo screening, broad produce screening and Groq-powered photo comparison require a working cloud key and connection. Explicit tomato or potato leaf screening can fall back to an installed local classifier. The optional AgroDoctor research checkpoints and semantic Farmer Chat reranker are separate assets. [Local leaf model details](agrodoctor-multicrop.md), [Farmer Chat reranker setup](farmer-chat-rag.md)

## Check the running API

- `/api/v1/doctor/capabilities` lists the active provider and local model availability in local mode.
- `/api/v1/health/ready` checks database, storage and active screening configuration. With a cloud key it checks configuration presence. Run the cloud check and an inference request to verify provider access.
- `python scripts/setup_ai.py check` inspects local bundles even when cloud vision is configured. `absent` means the model binary needs installation. `broken_artifact` means a binary or model card failed validation. The local installation command can rebuild either case.
