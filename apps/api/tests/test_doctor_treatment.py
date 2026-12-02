import pytest

from app import farmer_chat as chat
from app.doctor_treatment import guidance_for_screening
from tests.test_doctor_vision import finding, provider, upload
from tests.test_platform import client, session


def late_blight():
    return finding(part='leaf', produce_finding=None, subject='Tomato leaf', condition='Late blight',
                   marker='surface_growth', distinguishing_sign='Pale growth on the underside along fresh lesions.',
                   signs=['Irregular dark lesions with pale growth at the underside edge.'])


def test_ai_screening_and_reopened_case_share_verified_product_reference(client, session, monkeypatch):
    provider(monkeypatch, late_blight())
    response = upload(client, plot_id=session['plot_id'], plant_part='leaf')
    assert response.status_code == 200
    screened = response.json()
    guidance = screened['treatment_guidance']
    assert guidance['en']['products'][0]['registration'] == 'AP-1075'
    assert guidance['bn']['products'][0] == guidance['en']['products'][0]
    assert 'extension officer' in guidance['en']['summary']
    assert 'current Bangladesh label' in ' '.join(guidance['en']['steps'])
    assert 'today' in ' '.join(guidance['en']['short_term'])
    assert 'healthy transplants' in ' '.join(guidance['en']['long_term'])
    assert guidance['bn']['short_term'] != guidance['en']['short_term']
    checks = ' '.join(guidance['en']['product_checks'])
    assert 'protective equipment' in checks and 're-enter' in checks and 'before harvesting' in checks
    assert guidance['en']['products'][0]['source_url'] in {source['url'] for source in guidance['en']['sources']}
    assert 'g/L' not in str(guidance)
    path = '/api/v1/doctor/cases/' + screened['id']
    assert client.get(path).json()['treatment_guidance'] == guidance


@pytest.mark.parametrize(('image_result', 'expected'), [
    (finding(), 'storage'),
    (finding(part='leaf', condition='Late blight', marker='nonspecific'), 'uncertain'),
    (finding(part='leaf', condition='Late blight', crop_match='mismatch'), 'uncertain'),
    (finding(part='leaf', condition='Tomato yellow leaf curl virus', marker='distinct_damage_distribution'), 'nonchemical'),
])
def test_a_lookalike_a_mismatched_crop_or_produce_gets_no_product(client, session, monkeypatch, image_result, expected):
    provider(monkeypatch, image_result)
    response = upload(client, crop='tomato')
    assert response.status_code == 200
    guidance = response.json()['treatment_guidance']['en']
    assert guidance['status'] == expected
    assert not guidance['products']
    assert not guidance['product_checks']
    assert guidance['short_term'] and guidance['long_term']
    if expected == 'storage':
        assert 'If harvested' in guidance['short_term'][0]
        assert 'If still growing' in guidance['short_term'][1]


@pytest.mark.parametrize(('crop', 'condition', 'status', 'first_action', 'first_option'), [
    ('potato', 'Early_blight', 'registry_reference', 'spots with rings', 'AP-965'),
    ('potato', 'Late_blight', 'registry_reference', 'damp, shaded', 'AP-2534'),
    ('tomato', 'Leaf_Mold', 'field_management', 'olive-brown', None),
    ('tomato', 'Septoria_leaf_spot', 'field_management', 'pale-centered', None),
    ('tomato', 'Bacterial_spot', 'field_management', 'fresh spots', None),
    ('tomato', 'healthy', 'monitor', 'Compare several plants', None),
])
def test_local_leaf_results_have_crop_specific_advisory(crop, condition, status, first_action, first_option):
    result = {'crop': crop, 'classification': {'top_label': f'{crop}___{condition}', 'abstained': False}}
    guidance = guidance_for_screening(result, 'en')
    assert guidance['status'] == status
    assert first_action in guidance['short_term'][0]
    assert guidance['long_term']
    if first_option:
        assert guidance['products'][0]['registration'] == first_option
    else:
        assert guidance['products'] == []


def test_farmer_chat_uses_cited_treatment_references_instead_of_a_model_guess(monkeypatch):
    monkeypatch.setattr(chat, 'groq_json', lambda *args: pytest.fail('Treatment must be grounded by the reviewed catalog.'))
    reply, state = chat.make_turn('What fungicide is listed for potato late blight?', 'en', [], {}, {})
    assert 'Revus 250 SC' in reply['text'] and 'AP-2534' in reply['text']
    assert any('dae.gov.bd' in item['url'] for item in reply['sources'])
    dosage, _ = chat.make_turn('How much should I use per litre?', 'en', [], state, {})
    assert 'current label' in dosage['text']
    assert 'mL' not in dosage['text'] and 'Revus' not in dosage['text']


def test_a_saved_uncertain_screening_cannot_be_turned_into_a_product_recommendation(monkeypatch):
    monkeypatch.setattr(chat, 'groq_json', lambda *args: pytest.fail('Treatment routing must not ask the model to guess.'))
    context = {'case_id': 'case', 'treatment_guidance': {'en': {
        'status': 'uncertain', 'crop': 'potato', 'condition': None, 'products': [], 'sources': [], 'steps': [],
        'summary': 'There is not enough evidence to identify a treatment option.',
    }}}
    reply, _ = chat.make_turn('What fungicide should I spray for potato late blight?', 'en', [], {}, context)
    assert 'not enough evidence' in reply['text'] and 'Revus' not in reply['text']


def test_bengali_treatment_handles_inflection_and_keeps_differential_open(monkeypatch):
    monkeypatch.setattr(chat, 'groq_json', lambda *args: pytest.fail('Treatment routing must stay on verified entries.'))
    reply, _ = chat.make_turn('টমেটোর নাবি ধসায় কী ওষুধ আছে?', 'bn', [], {}, {})
    assert 'AP-1075' in reply['text']
    unclear, _ = chat.make_turn('টমেটোর আগাম বা নাবি ধসায় কী ওষুধ আছে?', 'bn', [], {}, {})
    assert 'AP-1075' not in unclear['text']
