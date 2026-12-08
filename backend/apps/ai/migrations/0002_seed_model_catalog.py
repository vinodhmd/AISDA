import re

from django.db import migrations

ANTHROPIC = 'anthropic'
OPENAI = 'openai'
GEMINI = 'google_gemini'
COMPATIBLE = 'openai_compatible'

MODELS = [
    ('Claude Fable 5', 'First Anthropic Mythos-class model — Great for long horizon asynchronous tasks', ANTHROPIC, 4),
    ('Claude Fable 5.1', 'Latest Anthropic Mythos-class model — Great for long horizon asynchronous tasks', ANTHROPIC, 4),
    ('Claude Fable 5.2', 'Anthropic model for long-running coding and agentic tasks', ANTHROPIC, 4),
    ('Claude Haiku 5.5', 'Claude Haiku 5.5', ANTHROPIC, 1),
    ('Claude Opus 5', 'Great for complex tasks', ANTHROPIC, 3),
    ('Claude Opus 5.5', 'Latest Anthropic model for complex tasks', ANTHROPIC, 3),
    ('Claude Sonnet 5', 'Previous Sonnet model', ANTHROPIC, 2),
    ('Claude Sonnet 5 (500K)', 'Latest Sonnet model, 500K context window', ANTHROPIC, 2),
    ('Claude Sonnet 5.5', 'Latest Sonnet model', ANTHROPIC, 2),
    ('DeepSeek V4.1 Flash', 'Multimodal DeepSeek model with 1M context', COMPATIBLE, 1),
    ('DeepSeek V4.1 Flash 1017', 'Multimodal DeepSeek 1017 snapshot with 1M context', COMPATIBLE, 1),
    ('Gemini 3.1 Pro', 'Cost-efficient for complex tasks', GEMINI, 2),
    ('Gemini 3.7 Flash', 'Fast and cost-efficient, 1M context', GEMINI, 1),
    ('Gemini 3.8 Flash', 'Fast and cost-efficient, 1M context', GEMINI, 1),
    ('Gemini 4 Argon', 'Frontier reasoning for coding and complex workflows', GEMINI, 2),
    ('Gemini 4 Carbon', 'High intelligence and frontier reasoning for coding and complex workflows', GEMINI, 2),
    ('Gemini 4 Hydrogen', 'Fast and cost-efficient, 1M context', GEMINI, 1),
    ('Gemini 4 Neon', 'Google model for coding and reasoning with a 1M context window', GEMINI, 2),
    ('GLM 5.3 Flash', 'Native vision and strong performance at lower cost, 1M context', COMPATIBLE, 1),
    ('GLM 5.4', 'Z.ai flagship reasoning model with native vision and 1M context', COMPATIBLE, 2),
    ('GPT-5.5', 'Best for complex tasks', OPENAI, 3),
    ('GPT-5.6 Luna', 'OpenAI model for small-scale automations', OPENAI, 1),
    ('GPT-5.6 Sol', 'OpenAI model for complex tasks', OPENAI, 3),
    ('GPT-5.6 Terra', 'OpenAI model for everyday tasks', OPENAI, 2),
    ('GPT-6 Astra', 'OpenAI model for complex reasoning and long-horizon agent tasks', OPENAI, 4),
    ('GPT-6 Luna', 'OpenAI model for focused, high-volume tasks', OPENAI, 1),
    ('GPT-6 Sol', 'OpenAI model for complex coding and agentic workflows', OPENAI, 2),
    ('GPT-6.1 Sol', 'OpenAI model for complex coding and agentic workflows', OPENAI, 2),
    ('GPT-6.1 Terra', 'Fast, efficient OpenAI model for visual reasoning, computer use, and writing', OPENAI, 1),
    ('GPT-6.2 Astra', 'OpenAI model for complex reasoning and long-horizon agent tasks', OPENAI, 4),
    ('GPT-6.2 Sol', 'OpenAI model for complex coding and agentic workflows', OPENAI, 2),
    ('Grok 4.5', 'xAI Grok 4.5 frontier model for coding and agentic tasks', COMPATIBLE, 2),
    ('Grok 4.6', 'xAI Grok 4.6 frontier model for coding and agentic tasks', COMPATIBLE, 2),
    ('Grok 4.7', 'xAI Grok 4.7 frontier model for coding and agentic tasks', COMPATIBLE, 2),
    ('Haiku 4.5', 'Fast and efficient responses', ANTHROPIC, 1),
    ('Kimi K3', 'Strong performance at lower cost', COMPATIBLE, 2),
    ('Kimi K3.1 Pro', 'Moonshot AI reasoning model with native vision and 1M context', COMPATIBLE, 2),
    ('Opus 4.6', 'Good for complex, multi-step agentic tasks', ANTHROPIC, 3),
    ('Opus 4.6 (500K)', 'Anthropic Claude Opus 4.6, 500K context window', ANTHROPIC, 3),
    ('Opus 4.7', 'Great for complex, multi-step agentic tasks', ANTHROPIC, 3),
    ('Opus 4.7 (500K)', 'Anthropic Claude Opus 4.7, 500K context window', ANTHROPIC, 3),
    ('Opus 4.8', 'Great for complex, multi-step agentic tasks', ANTHROPIC, 3),
    ('Prism (Claude)', 'Routes between Claude Opus 5.5, Claude Sonnet 5.5, and Claude Haiku 5.5 solver tiers.', ANTHROPIC, 3),
    ('Prism (GPT)', 'Routes between GPT-6.2 Sol deep, GPT-6 Luna xhigh fast, and GPT-6 Luna low solver tiers', OPENAI, 3),
    ('Sonnet 4.6', 'Latest Sonnet model with improved capabilities', ANTHROPIC, 2),
    ('Sonnet 4.6 (500K)', 'Anthropic Claude Sonnet 4.6, 500K context window', ANTHROPIC, 2),
]


def model_key(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def seed(apps, schema_editor):
    AIModel = apps.get_model('ai', 'AIModel')
    for name, description, provider, cost_tier in MODELS:
        AIModel.objects.update_or_create(
            key=model_key(name),
            defaults={'name': name, 'description': description, 'provider': provider, 'cost_tier': cost_tier},
        )


def unseed(apps, schema_editor):
    apps.get_model('ai', 'AIModel').objects.filter(key__in=[model_key(m[0]) for m in MODELS]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('ai', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(seed, unseed),
    ]
