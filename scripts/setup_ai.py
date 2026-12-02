"""Install and check the AI features from a fresh AgroSphere checkout."""
import argparse
import os
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]


def install_local(registry) -> None:
    missing = [card['model_id'] for card in registry.local_model_cards() if not card['available']]
    if not missing:
        return
    pip = [sys.executable, '-m', 'pip', 'install']
    cpu_index = [] if sys.platform == 'darwin' else [
        '--index-url', 'https://download.pytorch.org/whl/cpu',
    ]
    subprocess.run([*pip, '-r', 'apps/api/requirements-ml.txt', *cpu_index], cwd=ROOT, check=True)
    subprocess.run([*pip, '-r', 'ml/doctor/requirements-export.txt'], cwd=ROOT, check=True)
    subprocess.run(
        [sys.executable, 'scripts/install_doctor_models.py', '--output', str(registry.root), '--models', *missing],
        cwd=ROOT,
        check=True,
    )


def check_local(cards) -> bool:
    for card in cards:
        print(f"  {card['model_id']}: {card['artifact_status']}")
    return all(card['available'] for card in cards)


def check_cloud(vision_model: str, chat_models: tuple[str, ...]) -> bool:
    import httpx

    key = os.getenv('GROQ_API_KEY', '').strip()
    if not key:
        print('Set GROQ_API_KEY in the private root .env or backend environment.')
        return False
    try:
        response = httpx.get(
            'https://api.groq.com/openai/v1/models', headers={'Authorization': 'Bearer ' + key}, timeout=10,
        )
    except httpx.RequestError:
        print('Could not reach Groq. Check your internet connection and try again.')
        return False
    if response.status_code != 200:
        if response.status_code in {401, 403}:
            print('Groq rejected this key. Check the project credentials and permissions.')
        else:
            print(f'Groq model listing returned HTTP {response.status_code}.')
        return False
    try:
        available = {entry['id'] for entry in response.json()['data']}
    except (KeyError, TypeError, ValueError):
        print('Groq returned an unexpected model list.')
        return False
    print(f"  AgroDoctor vision ({vision_model}): {'listed' if vision_model in available else 'missing'}")
    for model in chat_models:
        print(f"  Farmer Chat ({model}): {'listed' if model in available else 'missing'}")
    print('The model list verifies credential access. Run an app request to check inference.')
    return vision_model in available and any(model in available for model in chat_models)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('local', 'check', 'cloud'), nargs='?', default='check')
    args = parser.parse_args()
    sys.path.insert(0, str(ROOT / 'apps/api'))
    try:
        from app import doctor_vision
        from app.doctor_models import DoctorRegistry
        from app.farmer_chat import groq_chat_models
    except ImportError:
        print('Install the API dependencies first with python -m pip install -r apps/api/requirements.txt.')
        return 1

    if args.action == 'cloud':
        return int(not check_cloud(doctor_vision.model_card()['version'], groq_chat_models()))

    registry = DoctorRegistry()
    if args.action == 'local':
        try:
            install_local(registry)
        except subprocess.CalledProcessError:
            print('AI model setup failed. Check the package or model download error above and retry.')
            return 1
    print('AgroDoctor local leaf models')
    local_ready = check_local(registry.local_model_cards())
    print('Groq cloud key: ' + ('configured; use the cloud check to verify access'
                                if doctor_vision.configured() else 'not configured'))
    print('Farmer Chat can use bundled guidance without a cloud key. Coverage is limited to its sources.')
    if not local_ready:
        print('Run python scripts/setup_ai.py local to install the standard leaf models.')
    if args.action == 'local':
        return int(not local_ready)
    return int(not (local_ready or doctor_vision.configured()))


if __name__ == '__main__':
    raise SystemExit(main())
