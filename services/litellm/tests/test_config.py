import yaml


def test_config_has_three_models_and_no_literal_master_key():
    with open("config.yaml", "r", encoding="utf-8") as fh:
        config = yaml.safe_load(fh)
    names = [m["model_name"] for m in config["model_list"]]
    assert names == ["straits-mock", "straits-bedrock", "straits-bedrock-haiku"]
    assert config["general_settings"]["master_key"].startswith("os.environ/")
